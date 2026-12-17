"""Review one candidate and rerun checks on the final version. Python 3.11+."""
from __future__ import annotations
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import subprocess
import sys
import tempfile
import time

VERSION = "1.1"
IDENT = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}")
EXCLUDE = {"__pycache__", ".git", ".venv", "node_modules", "artifacts", ".loop-work"}
ROOT = Path.cwd().resolve()

class Blocked(ValueError):
    """Missing precondition, invalid evidence, or a changed review base."""

def require(condition, message):
    if not condition:
        raise Blocked(message)

def nonempty(value):
    return isinstance(value, str) and bool(value.strip())

def identity(value):
    return isinstance(value, str) and IDENT.fullmatch(value) is not None

def digest(data):
    return hashlib.sha256(data).hexdigest()

def read(path):
    def pairs(items):
        obj = dict(items)
        require(len(items) == len(obj), "JSON에 중복 키가 있습니다.")
        return obj
    return json.loads(path.read_text(encoding="utf-8-sig"), object_pairs_hook=pairs)

def write(path, data):
    with path.open("x", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")

def local(root, path):
    require(nonempty(path) and not Path(path).is_absolute(), "프로젝트의 상대 경로를 사용하세요.")
    parts = Path(path).parts
    require(bool(parts) and ".." not in parts, "이 경로는 허용되지 않습니다.")
    p = root
    for part in parts:
        p = p / part
        require(not p.is_symlink(), "심볼릭 링크는 사용할 수 없습니다.")
    require(p.resolve().is_relative_to(root), "경로가 프로젝트를 벗어납니다.")
    return p

def snapshot(root, paths):
    items = {}
    def visit(p):
        require(not p.is_symlink(), "검증 범위에 심볼릭 링크가 있습니다.")
        if p.is_dir():
            for f in sorted(p.iterdir()):
                if f.name not in EXCLUDE and f.suffix != ".pyc":
                    visit(f)
        else:
            require(p.is_file(), f"파일을 찾지 못했습니다. {p.relative_to(root)}")
            require(p.name != ".env" and not p.name.startswith(".env."), "비밀 설정 파일을 범위에서 분리하세요.")
            with p.open('rb') as f:
                items[p.relative_to(root).as_posix()] = hashlib.file_digest(f, "sha256").hexdigest()
    for name in paths:
        p = local(root, name)
        require(not set(Path(name).parts) & EXCLUDE, "검증 산출물·캐시를 입력으로 사용할 수 없습니다.")
        require(p.exists(), f"지정한 검증 범위가 없습니다. {name}")
        visit(p)
    require(bool(items), "검증 범위에 파일이 없습니다.")
    return items

def validate(cfg, demo=False):
    require(isinstance(cfg, dict) and cfg.get("scope") == ("example" if demo else "product"),
            "미설정 또는 대상 구분 오류입니다. 실제 제품 설정은 scope=product로 작성하세요.")
    require(identity(cfg.get("change")), "변경 ID에는 영문·숫자·붙임표·밑줄을 사용하세요.")
    require(cfg.get("risk") in ("normal","medium","high","critical"), "위험 수준을 지정하세요.")
    for k in ("sources","protect","topics","checks","criteria"):
        require(isinstance(cfg.get(k), list) and cfg[k], k+" 항목이 비어 있습니다.")
    for k in ("sources","protect","topics"):
        require(all(map(nonempty, cfg[k])) and len(set(cfg[k])) == len(cfg[k]), k+" 중복 또는 빈 값")
    known = set()
    for c in cfg["checks"]:
        require(isinstance(c,dict) and identity(c.get("id")) and c['id'] not in known, "검사 ID 오류")
        known.add(c['id'])
        require(isinstance(c.get("argv"),list) and c["argv"] and all(map(nonempty,c["argv"])), "검사 명령 오류")
        require(nonempty(c.get("success")) and "\n" not in c["success"], "성공 문구를 지정하세요.")
        require(type(c.get("timeout",90)) is int and 1 <= c.get("timeout",90) <= 1800, "시간 제한 오류")
    ids, used = set(), set()
    for a in cfg["criteria"]:
        require(isinstance(a,dict) and identity(a.get("id")) and a["id"] not in ids, "인수 기준 ID 오류")
        ids.add(a["id"])
        require(nonempty(a.get("expect")) and isinstance(a.get("checks"), list) and a["checks"] and
                all(identity(i) and i in known for i in a['checks']), "인수 기준과 검사를 연결하세요.")
        used.update(a["checks"])
    require(used == known, "인수 기준에 연결되지 않은 검사가 있습니다.")
    require(isinstance(cfg.get("limits", []),list) and all(map(nonempty,cfg.get("limits",[]))), "제한 사항은 문자열 목록입니다.")

def fingerprints(root, cfg, path):
    files = snapshot(root, cfg["sources"])
    protected = snapshot(root, cfg["protect"] + [path])
    require(not set(files).intersection(protected), "검증 대상과 보호 경로가 겹칩니다.")
    def stamp(mapping):
        return digest(json.dumps(mapping, sort_keys=True).encode())
    return {"product":stamp(files), "basis":stamp(protected),
            "runner":digest(Path(__file__).read_bytes())}

def render_intact(folder, results):
    for r in results:
        if r.get("id")=="browser" and r.get("source")=="preview" and r.get("status")=="PASS":
            path=folder/"render.json"
            try:
                if path.is_symlink() or not path.is_file() or digest(path.read_bytes())!=r.get("render_sha256"):
                    return False
            except OSError:
                return False
    return True

def invoke(check, root, folder, session=None, after=0):
    argv = [sys.executable if i == "{python}" else i for i in check["argv"]]
    if session and check["id"]=="browser":
        argv.extend(["--session", session, "--after", str(after)])
    # No shell expansion. The project's own commands remain trusted code.
    keep = ("PATH","SystemRoot","SYSTEMROOT","WINDIR","COMSPEC","PATHEXT","TEMP","TMP","TMPDIR",
            "HOME","USERPROFILE","LOCALAPPDATA","APPDATA","VIRTUAL_ENV","LANG","LC_ALL",
            "PLAYWRIGHT_BROWSERS_PATH","LOOP_BROWSER","PROGRAMFILES","PROGRAMFILES(X86)")
    env = {k:os.environ[k] for k in keep if k in os.environ}
    env.update(PYTHONDONTWRITEBYTECODE="1",PYTHONUTF8="1",LOOP_TEST="1",LOOP_OUTPUT=str(folder))
    started = time.monotonic()
    result={"id":check["id"],"status":"BLOCKED","exit":None}
    # Never persist raw process output. A contract is satisfied only by exit 0 AND
    # an exact output line generated by the approved assertion adapter.
    with tempfile.TemporaryFile() as out:
        try:
            p = subprocess.Popen(argv, cwd=root, env=env, stdin=subprocess.DEVNULL, stdout=out,
                    stderr=subprocess.STDOUT, shell=False, start_new_session=os.name=="posix")
            try:
                rc = p.wait(timeout=check.get("timeout",90))
                result["exit"] = rc
                out.seek(0)
                marker=check['success'].encode()
                found=any(line.rstrip(b"\r\n")==marker for line in out)
                if rc == 0 and found:
                    result.update(status="PASS", reason="exit_and_evidence")
                elif rc == 0:
                    result.update(status="FAIL", reason="missing_evidence")
                elif rc == 77:
                    result.update(reason="prerequisite_unavailable")
                else:
                    result.update(status="FAIL",reason="nonzero_exit")
            except subprocess.TimeoutExpired:
                if os.name=="posix":
                    try: os.killpg(p.pid,signal.SIGKILL)
                    except ProcessLookupError: pass
                else:
                    subprocess.run(["taskkill","/F","/T","/PID",str(p.pid)],capture_output=True,check=False)
                    if p.poll() is None: p.kill()
                p.wait()
                result.update(reason="timeout")
        except OSError:
            result.update(reason="command_unavailable")
    result["ms"]=round((time.monotonic()-started)*1000)
    return result

def evaluate(root, cfg, path, phase="candidate", base=None, session=None):
    start=fingerprints(root,cfg,path)
    if base is not None:
        require(start==base['checked_hashes'], "확인한 버전과 재검증 직전의 파일이 다릅니다.")
    require(read(local(root,path))==cfg, "실행 직전 검증 설정이 달라졌습니다.")
    now=datetime.now(timezone.utc)
    run_id=now.strftime("%Y%m%dT%H%M%SZ")+"-"+secrets.token_hex(4)
    name=f"artifacts/{cfg['change']}/{run_id}"
    folder=local(root,name)
    folder.mkdir(parents=True,exist_ok=False)
    results=[]
    changed=False
    for check in cfg['checks']:
        if changed:
            results.append({"id":check["id"],"status":"BLOCKED","reason":"inputs_changed"})
            continue
        r=invoke(check,root,folder,session,base["review_time"] if base else 0)
        if cfg['scope']=='example' and check['id']=='browser':
            r['source']='preview' if session else 'playwright'
            if session and r["status"]=="PASS":
                proof=local(root,name+"/render.json")
                data=read(proof)
                r.update(engine=data["engine"],cases=len(data["cases"]),render_sha256=digest(proof.read_bytes()))
                print(f"브라우저 {r['engine']} · 화면 검사 {r['cases']}건",flush=True)
            elif session and r["exit"]==77:
                r["reason"]="missing_stale_changed_or_used_session"
                print("검사 번호, 검토 후 실행 여부, 파일 변경 또는 재사용 여부를 확인하고 화면 검사를 다시 실행하세요.")
        try:
            changed=fingerprints(root,cfg,path)!=start
        except (OSError, Blocked):
            changed=True
        if changed:
            r.update(status="BLOCKED",reason="inputs_changed")
        results.append(r)
        print(f"{r['status']:7} {check['id']}  {r['reason']}",flush=True)
    byid={r['id']:r["status"] for r in results}
    def combine(values):
        return "FAIL" if "FAIL" in values else "BLOCKED" if "BLOCKED" in values else "PASS"
    acs=[dict(a,status=combine([byid[i] for i in a["checks"]])) for a in cfg['criteria']]
    state=combine(byid.values())
    if not render_intact(folder,results):
        state="BLOCKED"
    if base is not None:
        try:
            if (digest(base['review_path'].read_bytes())!=base['review_sha256']
                    or digest(base['source_path'].read_bytes())!=base['report_sha256']
                    or not render_intact(base['source_path'].parent,base['results'])):
                state='BLOCKED'
        except OSError:
            state='BLOCKED'
    record={"version":VERSION, "time_utc":now.isoformat(),"run":run_id,"phase":phase,
            "scope":cfg['scope'],"change":cfg['change'],"risk":cfg["risk"],"hashes":start,
            "criteria":acs,"results":results,"status":state,"limits":cfg.get("limits",[]),
            "deployment":"NOT_PERFORMED","review":"PENDING" if phase=="candidate" else "RECORDED"}
    if base:
        record["candidate_run"]=base["run"]
        record["review_sha256"]=base["review_sha256"]
    report=folder/"report.json"
    write(report,record)
    if phase=="candidate" and state=="PASS":
        review={"run":run_id,"report_sha256":digest(report.read_bytes()),
                "independent_verification":"","topics":[{"topic":name,"reviewer":"","evidence":"",
                "decision":"pending","reason":"","recheck":[]} for name in cfg["topics"]]}
        write(folder/"review.json",review)
    print(state,report.relative_to(root))
    return record,folder

def review_base(root,cfg,path,review):
    rpath=local(root,review)
    require(rpath.name=="review.json" and rpath.parent.parent==root/"artifacts"/cfg["change"],
            "해당 변경의 후보 폴더에 있는 review.json을 사용하세요.")
    report=local(root, (rpath.parent/"report.json").relative_to(root).as_posix())
    review_digest=digest(rpath.read_bytes())
    r=read(rpath)
    base=read(report)
    require(review_digest==digest(rpath.read_bytes()), "판정 중 리뷰 기록이 변경됐습니다.")
    require(isinstance(r,dict) and isinstance(base,dict), "검토 기록 형식 오류")
    require(r.get("report_sha256")==digest(report.read_bytes()) and
            r.get("run")==base.get("run")==rpath.parent.name, "후보 실행 기록이 일치하지 않습니다.")
    require(base.get("phase")=="candidate" and base.get("scope")==cfg['scope'] and
            base.get("status")=="PASS" and base.get("change")==cfg["change"],"유효한 통과 후보가 필요합니다.")
    require(render_intact(report.parent,base['results']),"후보의 화면 검사 기록이 누락되었거나 변경됐습니다.")
    current=fingerprints(root,cfg,path)
    require(all(current[k]==base["hashes"][k] for k in ("runner","basis")), "검증 기준 또는 검사 도구가 달라졌습니다.")
    topics=r.get("topics")
    require(isinstance(topics,list) and all(isinstance(t,dict) and nonempty(t.get("topic")) for t in topics) and
            sorted(t.get("topic","") for t in topics)==sorted(cfg["topics"]), "주제가 누락되었거나 중복되었습니다.")
    known={c['id'] for c in cfg["checks"]}
    for t in topics:
        require(t.get("decision") in ("clear","fixed","deferred"), "미검토·차단 항목이 남았습니다.")
        require(all(nonempty(t.get(k)) for k in ("reviewer","evidence","reason")), "담당·근거·판단 사유가 필요합니다.")
        if t['decision']=="fixed":
            require(isinstance(t.get("recheck"),list) and t["recheck"] and
                    all(i in known for i in t["recheck"]), "수정 확인 검사 ID를 지정하세요.")
        if t['decision']=="deferred":
            require(t.get("nonblocking") is True and nonempty(t.get("followup")), "보류한 개선의 후속 조치를 명시하세요.")
    if cfg["risk"] in ("high","critical"):
        require(nonempty(r.get("independent_verification")), "독립 검증 담당과 대조 근거가 필요합니다.")
    require((current["product"]!=base["hashes"]["product"])==any(t["decision"]=="fixed" for t in topics),
            "후보 대비 제품 변경과 수정 기록이 일치하지 않습니다.")
    return {"results":base['results'],"review_time":max(rpath.stat().st_mtime,report.stat().st_mtime),
            "run":base['run'],"checked_hashes":current,"review_sha256":review_digest,"review_path":rpath,"source_path":report,"report_sha256":r["report_sha256"]}

def run(root, path="loop.json", demo=False, review=None, session=None):
    if session is not None:
        require(demo and path=="demo/browser.json" and isinstance(session,str)
                and re.fullmatch("[0-9a-f]{32}",session), "예제의 브라우저 검사 번호가 필요합니다.")
    cfg=read(local(root,path))
    validate(cfg,demo)
    if review:
        base=review_base(root,cfg,path,review)
        result,folder=evaluate(root,cfg,path,"recheck",base,session)
        return result,folder
    return evaluate(root,cfg,path,session=session)

def main():
    p=argparse.ArgumentParser(description="개발 공통기준 v1.0 · 실제 검증과 예제 분리")
    p.add_argument("action",choices=["run","demo","close","prove","doctor","serve"])
    p.add_argument("--review",help="후보 폴더 내 review.json 상대 경로")
    p.add_argument("--demo",action="store_true",help="예제 후보를 재검증할 때만 사용")
    p.add_argument("--browser",action="store_true",help="예제에서 브라우저 검사까지 요구")
    p.add_argument("--session",help="예제 검증실에서 발급한 일회용 브라우저 검사 번호")
    args=p.parse_args()
    require(args.session is None or args.browser, "--session은 --browser와 함께 사용하세요.")
    require(bool(args.review)==(args.action=="close"),"close 명령에서만 --review를 지정하세요.")
    require(not args.demo or args.action=="close","--demo는 close에서만 사용합니다.")
    demo=args.action=="demo" or args.demo
    require(not args.browser or demo, "브라우저 옵션은 예제에만 적용합니다.")
    if args.action=="doctor":
        print("Python",sys.version.split()[0],"Node",shutil.which("node") or "unavailable")
        print("제품 설정", "있음" if (ROOT/"loop.json").is_file() else "미연결")
        if (ROOT/"tools/check_browser.py").exists():
            rc=subprocess.call([sys.executable,"-B","tools/check_browser.py","--doctor"])
            return 2 if rc==77 else rc
        return 0
    if args.action in ("prove","serve"):
        tool="tools/prove.py" if args.action=="prove" else "demo/server.py"
        require((ROOT/tool).is_file(),"예제 전용 명령입니다. 실행 패키지의 최상위 폴더에서 사용하세요.")
        return subprocess.call([sys.executable,"-B",tool],cwd=ROOT)
    path=("demo/browser.json" if args.browser else "demo/plan.json") if demo else "loop.json"
    if not (ROOT/path).is_file():
        raise Blocked("실제 제품의 loop.json이 필요합니다. 예제는 demo 명령으로 분리했습니다.")
    rec,folder=run(ROOT,path,demo,args.review,args.session)
    if rec["scope"]=="example": print("가상 예제 전용 · 실제 제품 판정 제외")
    if rec["limits"]: print("범위 안내", " / ".join(rec["limits"]))
    if (folder/"review.json").is_file(): print("주제별 기록", (folder/"review.json").relative_to(ROOT))
    print("운영 배포 없음")
    return {"PASS":0,"FAIL":1,"BLOCKED":2}[rec["status"]]

if __name__=="__main__":
    try:
        sys.exit(main())
    except (ValueError,OSError,KeyError,TypeError) as e:
        print("BLOCKED",str(e),file=sys.stderr)
        sys.exit(2)
