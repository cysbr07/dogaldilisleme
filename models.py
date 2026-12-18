from pathlib import Path
import hashlib, json, subprocess, concurrent.futures
ROOT=Path(__file__).resolve().parent
LOCK=json.loads((ROOT/'assets.lock.json').read_text())
def download(item):
    key,name=item
    info=LOCK['models'][key]
    path=ROOT/'models'/key/name
    path.parent.mkdir(parents=True,exist_ok=True)
    def valid(p):
        return p.exists() and hashlib.sha256(p.read_bytes()).hexdigest()==info['sha256'][name]
    if valid(path): return
    temp=path.with_suffix('.part')
    url=f"https://huggingface.co/{info['repo']}/resolve/{info['revision']}/{name}"
    subprocess.run(['curl','--retry','3','--max-time','300','-fsSL',url,'-o',str(temp)],check=True)
    if not valid(temp): raise ValueError(name)
    temp.replace(path)
    print(key,name,flush=True)
if __name__=='__main__':
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        list(pool.map(download,[(key,n) for key in LOCK['models'] for n in ['model.safetensors','config.json','tokenizer.json','tokenizer_config.json','special_tokens_map.json','vocab.txt']]))
