'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'afiliados/medusa'),mat=path.join(out,'materiales'),tmp=path.join(root,'.footer-prueba');
const get=p=>fs.readFileSync(path.join(root,p),'utf8'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const core=['original/k2p.js','original/k4b.js','original/k5b.js','almacen.js','nucleo.js','ambiente.js','recursivo.js'].map(p=>get('kipu/'+p)).join('\n;\n');
const ctx=vm.createContext({crypto:crypto.webcrypto,TextEncoder,TextDecoder,structuredClone,console});ctx.window=ctx;vm.runInContext(core+'\n;'+get('experimentos/topologia/topologia.js')+'\n;'+get('experimentos/topologia-estricta/estricta.js'),ctx);
const {N,A,R,T,E}=vm.runInContext('({N:Nucleo,A:Ambiente,R:Recursivo,T:TopologiaPosicional,E:Estricta})',ctx);
const open=async b=>{const st=N.memoria();await N.restaurar(st,new Uint8Array(b),A.usar(N));return R.conectar(N,A,st)};

(async()=>{
 const shared=path.join(root,'laboratorio-topologia-estricta'),common=path.join(shared,'materiales');
 const shops=[{dir:shared,size:4170,html:'e5e153c24020d99b7c244e9641b4e3c3a0485fd212a3343c09e9c2d0e3232ae1'},{dir:out,size:3422,html:'682ddc4c757e0c9782bed2bf76cd21478516e88ac44a4e34f6da13e88ae018d1'}];
 const oldJ='f6ac113975b508289e83629e3032b71d93ce68ad34061671c5e9ed2b22520d42';
 const exact=(d,h)=>{const b=fs.readFileSync(path.join(d,h));assert.equal(hash(b),h);return b};
 let js=exact(common,oldJ).toString('utf8');
 function rep(a,b){assert(js.includes(a),a);js=js.replace(a,b)}
 rep("refresh.before(trigger);","document.getElementById('footerConfig').append(trigger);");
 rep("trigger.className='sync';","trigger.className='footer-config';");
 const start=js.indexOf(" trigger.innerHTML="),end=js.indexOf("\n",start);
 assert(start>=0);js=js.slice(0,start)+" trigger.textContent='Configuración';"+js.slice(end);
 const a=js.indexOf(" const themes=['auto','light','dark'];function theme()"),b=js.indexOf("\n",js.indexOf("matchMedia('(prefers-color-scheme: dark)').addEventListener",a));
 assert(a>=0&&b>a);
 js=js.slice(0,a)+String.raw` const themes=['auto','light','dark'],media=matchMedia('(prefers-color-scheme: dark)');
 function theme(){const actual=V.theme==='auto'?(media.matches?'dark':'light'):V.theme;document.documentElement.dataset.kTheme=actual;const btn=$('themeMode'),dark=actual==='dark';
 btn.innerHTML=dark?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 14.2A9 9 0 0 1 9.8 3.2 9 9 0 1 0 20.8 14.2Z"/></svg><span>Oscuro</span>':'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg><span>Claro</span>';
 btn.setAttribute('aria-label','Tema '+(dark?'oscuro. Cambiar a claro':'claro. Cambiar a oscuro'));btn.title=btn.getAttribute('aria-label');btn.setAttribute('aria-pressed',String(dark));try{localStorage.setItem('kobalt-tema',V.theme)}catch{}}
 try{const t=localStorage.getItem('kobalt-tema');if(themes.includes(t))V.theme=t}catch{}theme();$('themeMode').onclick=()=>{V.theme=document.documentElement.dataset.kTheme==='dark'?'light':'dark';theme()};media.addEventListener?.('change',()=>{if(V.theme==='auto')theme()});`+js.slice(b);
 new vm.Script(js);const J=hash(Buffer.from(js));fs.writeFileSync(path.join(common,J),js);
 const css=String.raw`
/* Presentación mínima: configuración fuera de la cabecera, tema inequívoco. */
.header-inner{grid-template-columns:auto minmax(0,1fr) auto}
.header-inner>#themeMode{grid-column:3;grid-row:1;width:auto;min-width:0;padding:0 12px;gap:6px;font-size:12px}
#themeMode::before{display:none}#themeMode svg{width:18px;height:18px;flex:none;stroke:currentColor;fill:none;stroke-width:1.8}
.footer{margin-top:20px;padding:20px 0 24px}.footer-inner{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 18px;font-size:12px;text-align:center}.footer-inner>p{margin:0}.footer a{color:inherit;text-decoration:underline;text-underline-offset:3px}.footer-config{min-height:36px;border:0;background:none;color:var(--ink-3);font-size:12px;padding:4px 8px;text-decoration:underline;text-underline-offset:3px}.footer-config:hover{color:var(--ink)}
@media(max-width:720px){.header-inner{grid-template-columns:auto minmax(0,1fr) auto;gap:6px}.header-inner>#themeMode{height:40px;padding:0 8px;gap:4px;font-size:11px}.searchbox{min-width:0}.footer{padding:16px 0 22px}}
`;
 const results=[];
 for(const s of shops){
 const file=path.join(s.dir,'topologia.k5b'),before=fs.readFileSync(file);assert.equal(before.length,s.size);
 const t=await open(before),old=await E.abrir(t);assert.deepEqual(Array.from(old.ui),[s.html,oldJ]);const mat=path.join(s.dir,'materiales');
 let html=exact(mat,s.html).toString('utf8');const footer=/<footer class="footer">[\s\S]*?<\/footer>/;assert(footer.test(html));html=html.replace(footer,'<footer class="footer"><div class="footer-inner"><p>Desarrollado con amor por <a href="https://kobaltsoftware.co/" target="_blank" rel="noopener noreferrer">kobaltsoftware.co</a></p><div id="footerConfig"></div></div></footer>');
 html=html.replace('</style></head>',css+'\n</style></head>');const H=hash(Buffer.from(html));fs.writeFileSync(path.join(mat,H),html);
 const packs=Array.from(await old.query(E.at(0,3)),x=>x.emit);
 await t.api.asignar([{tabla:'Realizacion',entidad:0,dimension:'r',valor:T.codificar({emit:H})},{tabla:'Realizacion',entidad:1,dimension:'r',valor:T.codificar({emit:J})}],'footer-tema');
 const after=Buffer.from(await t.exportar()),next=await E.abrir(await open(after));assert(after.subarray(0,before.length).equals(before));assert.deepEqual(Array.from(next.ui),[H,J]);assert.equal(next.fuente,old.fuente);assert.equal(next.comercio.trajectory,old.comercio.trajectory);assert.deepEqual(Array.from(await next.query(E.at(0,3)),x=>x.emit),packs);assert.deepEqual(Array.from((await E.abrir(t,old.head)).ui),Array.from(old.ui));
 fs.writeFileSync(file,after);fs.mkdirSync(tmp,{recursive:true});fs.writeFileSync(path.join(tmp,s.dir===shared?'kobalt-anterior.k5b':'medusa-anterior.k5b'),before);results.push({dir:path.relative(root,s.dir),H,J,head:next.head,delta:after.length-before.length});
 }fs.writeFileSync(path.join(tmp,'datos.json'),JSON.stringify(results));console.log('FOOTER EXTENSION '+JSON.stringify(results));
})().catch(e=>{console.error(e);process.exitCode=1});
