"""Maximise les visites entières avec OR-Tools CP-SAT (9.15)."""
import json
import subprocess
import sys
from collections import defaultdict
from pathlib import Path
from ortools.sat.python import cp_model

ROOT = Path(__file__).resolve().parents[1]
variant=sys.argv[1] if len(sys.argv)>1 else None
data = json.loads(subprocess.check_output(["node", "scripts/december-model-input.mjs", *([variant] if variant else [])], cwd=ROOT))
model = cp_model.CpModel()
jobs, picked, start, members = {}, {}, {}, defaultdict(list)
hours = defaultdict(list)
staff_days = defaultdict(list)

def minute(time):
    h, m = map(int, time.split(":"))
    return h * 60 + m

for client in data["clients"]:
    cost = []
    for index, req in enumerate(client["requests"], 1):
        key = f"{client['id']}-{index}"
        lo = minute(req["start"])
        hi = min(minute(req["end"]), minute(req.get("finishBy") or req["end"])) - req["minutes"]
        jobs[key] = (client, req, lo, hi)
        picked[key] = model.new_bool_var(key)
        start[key] = model.new_int_var(lo, max(lo, hi), "t"+key)
        cost.append(picked[key] * req["minutes"] * client["team"])
        if lo > hi or req["minutes"]*client["team"] > client["total"]-client["used"]:
            model.add(picked[key] == 0)
            continue
        for p in data["profiles"]:
            window = data["days"][req["date"]]["windows"][p["id"]]
            if window["status"] != "confirmed" or req["minutes"] > p["capacity"]:
                continue
            if client["zone"] not in p["zones"] or (client["badge"] and client["badge"] not in p["badges"]):
                continue
            if not any(s["code"] == client["skill"] and s["verified"] and s["months"] >= client["months"]
                       and (not s.get("validTo") or s["validTo"] >= req["date"]) for s in p["skills"]):
                continue
            staff_days[p["id"], req["date"]].append(key)
    model.add(sum(cost) <= client["total"]-client["used"])

for p in data["profiles"]:
    pid = p["id"]
    for date, day in data["days"].items():
        window = day["windows"][pid]
        keys = staff_days[pid, date]
        if not keys:
            continue
        lookup = {place:i for i,place in enumerate(day["places"])}
        def travel(a,b):
            return day["trips"][lookup[a]][lookup[b]]
        fixed = sorted((v for v in day["fixed"] if v["staff"] == pid),key=lambda v:v["start"])
        previous = p["base"]
        available = minute(window["departureTime"])
        instances = defaultdict(list)
        for following in [*fixed,None]:
            end = minute(following["start"]) if following else 1440
            slots = {}
            for key in keys:
                c,r,lo,hi = jobs[key]
                low = max(lo,minute(window["start"]),available)
                high = min(hi,min(end,minute(window["end"]))-r["minutes"])
                if low <= high:
                    slots[key]=(c["id"],r["minutes"],low,high)
            # Un flot unique relie les visites réellement consécutives de cet intervalle.
            outgoing, incoming = defaultdict(list), defaultdict(list)
            first_arcs, last_arcs = [], []
            for key,(place,duration,low,high) in slots.items():
                x = model.new_bool_var("")
                instances[key].append(x)
                model.add_linear_constraint(start[key],low,high).only_enforce_if(x)
                earliest = available + travel(previous,place)
                if earliest <= high:
                    arc = model.new_bool_var("")
                    first_arcs.append(arc)
                    incoming[key].append(arc)
                    model.add(start[key] >= earliest).only_enforce_if(arc)
                last = end-duration-(travel(place,following["place"]) if following else 0)
                if last >= low:
                    arc = model.new_bool_var("")
                    last_arcs.append(arc)
                    outgoing[key].append(arc)
                    model.add(start[key] <= last).only_enforce_if(arc)
                for other,(dest,_,_,latest) in slots.items():
                    lag = duration + travel(place,dest)
                    if other != key and low+lag <= latest:
                        arc = model.new_bool_var("")
                        outgoing[key].append(arc)
                        incoming[other].append(arc)
                        model.add(start[other] >= start[key]+lag).only_enforce_if(arc)
            model.add(sum(first_arcs) <= 1)
            model.add(sum(last_arcs) == sum(first_arcs))
            for key in slots:
                model.add(sum(incoming[key]) == instances[key][-1])
                model.add(sum(outgoing[key]) == instances[key][-1])
            if following:
                previous = following["place"]
                available = max(minute(window["departureTime"]),minute(following["end"]))
        for key, choices in instances.items():
            assigned=model.new_bool_var("")
            model.add(sum(choices)==assigned)
            members[key].append((pid,assigned))
            hours[pid].append(jobs[key][1]["minutes"]*assigned)
    model.add(sum(hours[pid]) <= p["capacity"])
for key,(client,*_) in jobs.items():
    model.add(sum(v for _,v in members[key]) == client["team"]*picked[key])
    if key in data["pinned"]:
        at,team=data["pinned"][key]
        model.add(picked[key]==1)
        model.add(start[key]==at)
        for pid,v in members[key]:
            model.add(v==int(pid in team))

def objective_minutes():
    progress=[]
    for p in data["profiles"]:
        contract=p["monthlyContracts"]["2026-12"]
        deficit=max(0,p["capacity"]-(contract["max"]-contract["target"]))
        gain=model.new_int_var(0,deficit,"")
        model.add(gain<=sum(hours[p["id"]]))
        progress.append(gain)
    return sum(progress)

# Le nombre de journées servies départage les solutions avec autant de visites.
active_days=[]
for date in data["days"]:
    visits=[picked[k] for k,(_,r,_,_) in jobs.items() if r["date"]==date]
    if visits:
        active=model.new_bool_var("")
        model.add_max_equality(active,visits)
        active_days.append(active)
weight=len(active_days)+1
model.maximize(weight*sum(picked.values())+sum(active_days))
if variant=="staff":
    model.maximize(objective_minutes())
elif variant=="placement":
    active_people=[]
    for p in data["profiles"]:
        has_visit=model.new_bool_var("")
        model.add(sum(hours[p["id"]])>=1).only_enforce_if(has_visit)
        active_people.append(has_visit)
    model.maximize(sum(active_people))
solver=cp_model.CpSolver()
solver.parameters.num_workers=8
solver.parameters.max_time_in_seconds=180
status=solver.solve(model)
if status not in (cp_model.OPTIMAL,cp_model.FEASIBLE):
    raise RuntimeError(solver.status_name(status))
if variant=="staff":
    print(json.dumps({"referenceKey":data["referenceKey"],"gainMinutes":round(solver.objective_value),"boundMinutes":int(solver.best_objective_bound+1e-5)}))
    sys.exit(0)
if variant=="placement":
    print(json.dumps({"referenceKey":data["referenceKey"],"people":round(solver.objective_value),"bound":int(solver.best_objective_bound+1e-5)}))
    sys.exit(0)
count=sum(solver.value(x) for x in picked.values())
bound=int(solver.best_objective_bound+1e-5)//weight
if status==cp_model.OPTIMAL:
    # À couverture identique, rapprocher les salariés de leurs objectifs individuels.
    model.add(sum(picked.values())==count)
    model.add(sum(active_days)==sum(solver.value(d) for d in active_days))
    model.maximize(objective_minutes())
    secondary=cp_model.CpSolver()
    secondary.parameters.num_workers=8
    secondary.parameters.max_time_in_seconds=40
    if secondary.solve(model) in (cp_model.OPTIMAL,cp_model.FEASIBLE):
        solver=secondary
assignments={k:[solver.value(start[k]),[p for p,x in members[k] if solver.value(x)]] for k in jobs if solver.value(picked[k])}
out={"month":"2026-12","recipe":1,"stamp":data["stamp"],"assignments":assignments,"upperBound":bound,
     "daysCovered":sum(solver.value(d) for d in active_days)}
if variant:
    out["assignments"]={k:v for k,v in assignments.items() if k not in data["pinned"]}
    out["referenceKey"]=data["referenceKey"]
    print(json.dumps(out,ensure_ascii=True,separators=(",",":")))
    sys.exit(0)
(ROOT/"december-solution.js").write_text("const decemberSolution = "+json.dumps(out,ensure_ascii=False,separators=(",",":"))+";\nif (typeof module !== 'undefined') module.exports = decemberSolution;\n",encoding="utf8")
print(solver.status_name(status),len(assignments),out["upperBound"],out["daysCovered"],flush=True)
