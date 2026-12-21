"""Run from the project root. Each independent block has a deterministic seed."""
import argparse, hashlib, json, os
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent
TABLE = ROOT / "base.csv"
CHUNK = 1_000_000

def block(args):
    index, size, seed, folder = args
    path = folder / f"{index}-{size}.json"
    if path.exists():
        return json.loads(path.read_text())
    table = np.loadtxt(TABLE, dtype=np.int64, delimiter=",")
    # Combine identical paid-round payouts before integer sampling.
    payouts, rev = np.unique(table[:, 2], return_inverse=True)
    weights = np.zeros(len(payouts), dtype=np.int64)
    np.add.at(weights, rev, table[:, 1])
    ends = np.cumsum(weights)
    rng = np.random.default_rng(np.random.SeedSequence([seed, index]))
    amounts = payouts[np.searchsorted(ends, rng.integers(ends[-1], size=size), side="right")]
    result = [int(amounts.sum()), int(amounts.max()), int((amounts == 6969600).sum())]
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(result))
    temp.replace(path)
    return result

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--rounds", type=int, default=10**9)
    parser.add_argument("--seed", type=int, default=137)
    args = parser.parse_args()
    folder = ROOT / "checkpoints" / (hashlib.sha256(TABLE.read_bytes()).hexdigest()[:12] + "-" + str(args.seed))
    folder.mkdir(parents=True, exist_ok=True)
    tasks = [(start//CHUNK, min(CHUNK,args.rounds-start),args.seed,folder) for start in range(0,args.rounds,CHUNK)]
    with ProcessPoolExecutor(max_workers=min(4,os.cpu_count() or 1)) as pool:
        results = list(pool.map(block,tasks,chunksize=8))
    report = dict(rounds=args.rounds, seed=args.seed, actualRTP=sum(r[0] for r in results)/100/args.rounds,
                  maximumObserved=max(r[1] for r in results)/100, maxWinHits=sum(r[2] for r in results))
    (ROOT/"verification.json").write_text(json.dumps(report,indent=2))
    print(report)

