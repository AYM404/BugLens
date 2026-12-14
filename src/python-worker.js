export default String.raw`// Loaded as raw text into a fresh worker in an opaque, network-disabled frame.
self.onmessage=async({data})=>{
 try{
 if(data.assets){
 const assets=data.assets
 self.fetch=async path=>{
 const file=String(path).split('/').pop()
 if(!Object.hasOwn(assets,file))throw Error('Unavailable')
 return new Response(assets[file],{headers:{'Content-Type':file.endsWith('wasm')?'application/wasm':'application/octet-stream'}})
 }
 const py=await self.loadPyodide({indexURL:'https://runtime.invalid/',jsglobals:Object.create(null),stdout:()=>{},stderr:()=>{}})
 const solve=py.runPython("\nimport io,sys\nclass Output(io.StringIO):\n def write(self,s):\n  if self.tell()+len(s)>8192: raise ValueError('Output limit')\n  return super().write(s)\ndef solve(code,case):\n before=sys.stdin,sys.stdout,sys.stderr\n out=Output()\n sys.stdin,sys.stdout,sys.stderr=io.StringIO(case+'\\n'),out,Output()\n try:\n  exec(code,{'__name__':'__main__'})\n  return out.getvalue().strip()\n finally:\n  sys.stdin,sys.stdout,sys.stderr=before\nsolve")
 self.onmessage=({data:input})=>{
 try{self.postMessage({output:solve(data.code,input)})}catch{self.postMessage({error:'Python failed. Check the input format, syntax and output limit.'})}
 }
 self.postMessage({ready:true})
 }
 }catch{self.postMessage({error:'Could not start the local Python runtime.'})}
}`
