"""Schema-scoped migrations for the shared SoundValue project; never uses db push."""
import argparse,hashlib,json,os,re,shutil,subprocess,tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
TARGET='tlzsbkukdhycgzwzdlla'
BOOTSTRAP_HASH='29e88d392ee77d2eeffc149a1c71b3f8ae6dfd190a2ebdfe7fdfceef327e94af'
def literal(value):return "'"+str(value).replace("'","''")+"'"
def query(statement,write=False):
    with tempfile.TemporaryDirectory(prefix='bookfolio-schema-') as directory:
        file=Path(directory)/'query.sql';file.write_text(statement,encoding='utf-8')
        cli=os.environ.get('SUPABASE_CLI') or shutil.which('supabase')
        command=[cli] if cli else [shutil.which('pnpm') or 'pnpm','dlx','supabase@3.4.0']
        result=subprocess.run(command+['db','query','--remote='+TARGET,'--file',str(file),'--output','json']+(['--yes'] if write else ['--read-only']),cwd=directory,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,env={**os.environ,'CI':'true'},timeout=300)
        if result.returncode:raise RuntimeError('Supabase migration failed; check login, project status and SQL. Raw SQL/data is not printed.')
        return json.loads(result.stdout.decode('utf-8-sig'))['rows']
def files():return {p.name:(p,hashlib.sha256(p.read_bytes()).hexdigest()) for p in sorted((ROOT/'supabase/migrations').glob('*.sql'))}
def current():return query("select coalesce(to_jsonb(s)->'migration_checksums','{}'::jsonb) as checksums from bookfolio._migration_state s")[0]['checksums']
def baseline():
    expected=json.loads((ROOT/'supabase/bookfolio-baseline.json').read_text(encoding='utf-8'))
    local=files()
    if any(name not in local or local[name][1]!=checksum for name,checksum in expected.items()):raise RuntimeError('Baseline files changed; do not rebaseline automatically.')
    value=literal(json.dumps(expected))+'::jsonb'
    query("begin;select pg_advisory_xact_lock(182731,49);do $$ begin if not exists(select 1 from bookfolio._migration_state where schema_hash="+literal(BOOTSTRAP_HASH)+") then raise exception 'Unexpected schema';end if;end $$;alter table bookfolio._migration_state add column if not exists migration_checksums jsonb not null default '{}'::jsonb;update bookfolio._migration_state set migration_checksums="+value+" where migration_checksums='{}'::jsonb;do $$ begin if (select migration_checksums from bookfolio._migration_state)<>"+value+" then raise exception 'Baseline differs';end if;end $$;commit;",True)
    print('Registered',len(expected),'existing migrations as applied; no business SQL was replayed.')
def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('command',choices=['status','apply','baseline']);args=parser.parse_args()
    if args.command=='baseline':baseline();return
    applied=current();local=files()
    if not applied:raise RuntimeError('No baseline. Validate the imported database and run the explicit baseline command first.')
    for name,checksum in applied.items():
        if name not in local or local[name][1]!=checksum:raise RuntimeError('Applied migration changed or missing: '+name)
    pending=[name for name in local if name not in applied]
    if any(name<=max(applied) for name in pending):raise RuntimeError('Only append new migration versions after the baseline.')
    print('Applied:',len(applied),'Pending:',len(pending))
    for name in pending:print(name)
    if args.command=='status' or not pending:return
    sql=['begin;',"set local lock_timeout='10s';set local statement_timeout='120s';set local search_path=bookfolio,extensions,pg_catalog;select pg_advisory_xact_lock(182731,49);",'do $$ begin if (select migration_checksums from bookfolio._migration_state)<>'+literal(json.dumps(applied))+"::jsonb then raise exception 'Concurrent migration';end if;end $$;"]
    for name in pending:
        text=local[name][0].read_text(encoding='utf-8-sig')
        if re.search(r'\bpublic\.|\b(?:on|references)\s+auth\.|^\s*(?:begin|commit|rollback)\s*;',text,re.I|re.M):raise RuntimeError('Migration must stay in bookfolio and must not manage its own transaction: '+name)
        sql.append(text);sql.append('update bookfolio._migration_state set migration_checksums=migration_checksums||'+literal(json.dumps({name:local[name][1]}))+'::jsonb;')
    sql.append('commit;');query('\n'.join(sql),True);print('Applied new migrations atomically.')
if __name__=='__main__':
    try:main()
    except Exception as error:raise SystemExit(str(error) if isinstance(error,RuntimeError) else type(error).__name__)
