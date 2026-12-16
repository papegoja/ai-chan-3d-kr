"""Low-rank residual shapes. The unposed mesh stays the basis."""
import sys
import numpy as np
from pathlib import Path
root=Path(sys.argv[1])
n,m,k=map(int,sys.argv[2:5])
x=np.fromfile(root/'samples',dtype='<f4').reshape(n,2,m,3)
# Weight a 0.1 change of normal like a one-millimetre position change.
x[:,1]*=.01
v=x.reshape(n,-1)
importance=np.ones(n,dtype='<f4')
importance[list(map(int,sys.argv[5:]))]=4
weighted=v*importance[:,None]
e,u=np.linalg.eigh(weighted@weighted.T)
modes=u[:,::-1][:,:k].copy()
scale=np.max(np.abs(modes),axis=0)
weights=modes/scale/importance[:,None]
basis=(modes.T@weighted)*scale[:,None]
err=(v-weights@basis).reshape(n,2,m,3)
dist=np.linalg.norm(err[:,0],axis=-1)*1000
norm=np.linalg.norm(err[:,1],axis=-1)*100
info=dict(rank=k,frames=n,vertices=m,rmsMm=float(np.mean(dist**2)**.5),maxMm=float(dist.max()),
          p99Mm=float(np.quantile(dist,.99)),p99Normal=float(np.quantile(norm,.99)),
          worst=list(map(int,np.unravel_index(dist.argmax(),dist.shape))))
print(info)
weights.astype('<f4').tofile(root/'weights')
basis=basis.reshape(k,2,m,3)
basis[:,1]*=100
basis.astype('<f4').tofile(root/'targets')
