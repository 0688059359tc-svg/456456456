import argparse,json
from pathlib import Path
import numpy as np
root=Path(__file__).resolve().parent
table=np.loadtxt(root/"base.csv",delimiter=",",dtype=np.int64)
payout,inv=np.unique(table[:,2],return_inverse=True)
mass=np.zeros(len(payout),dtype=np.int64)
np.add.at(mass,inv,table[:,1])
prob=mass/mass.sum()
rng=np.random.default_rng(9387)
out={}
for n in [10,25,50,100,250,500,1000,5000,10000,100000,1000000,10000000,100000000,1000000000]:
    # Each multinomial draw gives the full payout histogram of one independent session.
    sample=rng.multinomial(n,prob,size=2000)@payout/(100*n)
    bins=np.histogram(sample,bins=[0,.5,.85,.92,.96,1.0000000000000002,np.inf])[0]/len(sample)
    mean=float(sample.mean())
    se=sample.std(ddof=1)/np.sqrt(len(sample))
    out[n]=dict(samples=len(sample),mean=mean,median=float(np.median(sample)),p05=float(np.quantile(sample,.05)),
                p95=float(np.quantile(sample,.95)),variance=float(sample.var(ddof=1)),meanCI95=[mean-1.96*se,mean+1.96*se],
                frequencies=bins.tolist())
(root/"session-rtp.json").write_text(json.dumps(out,indent=2))

