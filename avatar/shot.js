const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1080}});
await p.goto('file://'+__dirname+'/avatar.html');await p.evaluate(()=>document.fonts.ready);
console.log(await p.evaluate(()=>['Michroma','700 10px Montserrat'].map(f=>document.fonts.check(f.includes('px')?f:'10px '+f))));
await p.screenshot({path:__dirname+'/teslapartslutsk_avatar.png'});await b.close();})();
