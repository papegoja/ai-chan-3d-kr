// Switch the registered moving powder and lid ribbon together at both
// levels of detail.
export function setRoseShadow(root,enabled){
  root.traverse(obj=>{
    const u=obj.material?.uniforms?.roseShadow
    if(u)u.value=enabled?1:0
  })
}
