const page = await figma.getNodeByIdAsync('0:1');
if (!page || page.type !== 'PAGE') throw new Error('StudyLocker page missing');
await figma.setCurrentPageAsync(page);
$fig.get(page.id).set({name:'StudyLocker · Design & prototype'});
const inspected = await figma.getNodeByIdAsync('6:183');
if (inspected) $fig.get(inspected.id).remove();

const primitives=$fig.varCollection({name:'StudyLocker / Primitives',modes:['Value']});
const theme=$fig.varCollection({name:'StudyLocker / Theme',modes:['Light','Dark']});
const colors={
  bg:['#F7F8F7','#101411'],surface:['#FFFFFF','#171D19'],subtle:['#EEF2EF','#202822'],
  text:['#18271E','#EDF4EF'],muted:['#5E6F63','#A0B0A5'],border:['#DCE4DE','#303D33'],
  accent:['#286344','#A5CEB5'],accentText:['#FFFFFF','#14281C'],softGreen:['#E7F0E9','#23372B'],
  warning:['#795519','#E2BD78'],warningBg:['#FBF0D9','#3A301F'],danger:['#A23E3E','#EDAAAA']
};
const v={};
for(const [name,values] of Object.entries(colors)){
 const refs=values.map((value,i)=>primitives.colorVar({name:name+'/'+(i?'dark':'light'),values:{Value:value},scopes:[],codeSyntax:{WEB:'var(--primitive-'+name+'-'+i+')'}}));
 v[name]=theme.colorVar({name:'color/'+name,values:{Light:refs[0],Dark:refs[1]},scopes:['FRAME_FILL','SHAPE_FILL','TEXT_FILL','STROKE_COLOR'],codeSyntax:{WEB:'var(--'+name+')'}});
}
for(const n of [4,8,12,16,20,24,32,40,48,64]) v['s'+n]=primitives.numVar({name:'space/'+n,values:{Value:n},scopes:['GAP'],codeSyntax:{WEB:'var(--space-'+n+')'}});
for(const n of [8,12,16,24]) v['r'+n]=primitives.numVar({name:'radius/'+n,values:{Value:n},scopes:['CORNER_RADIUS'],codeSyntax:{WEB:'var(--radius-'+n+')'}});
const fill=k=>[{type:'SOLID',color:v[k]}];
const styles={};
for(const [name,size,style] of [['Body',16,'Regular'],['Label',14,'SemiBold'],['Caption',12,'Medium'],['Heading',28,'SemiBold'],['Card title',20,'SemiBold']]){
 styles[name]=$fig.textStyle({name:'StudyLocker/'+name,fontName:{family:'Manrope',style},fontSize:size,lineHeight:{unit:'PERCENT',value:150}});
}
styles.Display=$fig.textStyle({name:'StudyLocker/Display',fontName:{family:'Instrument Serif',style:'Regular'},fontSize:76,lineHeight:{unit:'PERCENT',value:105}});
const txt=(s,style='Body',color='text')=>$fig.text({characters:s,textStyle:styles[style],fills:fill(color)});
const pad=n=>({paddingTop:v['s'+n],paddingBottom:v['s'+n],paddingLeft:v['s'+n],paddingRight:v['s'+n]});
const components={};
const btn=[];
for(const Style of ['Primary','Secondary','Danger'])for(const State of ['Default','Hover','Disabled']){
 const bg=Style==='Primary'?'accent':'surface',fg=Style==='Primary'?'accentText':Style==='Danger'?'danger':'text';
 btn.push($fig.component({name:`Style=${Style}, State=${State}`,layoutMode:'HORIZONTAL',height:44,layoutSizingVertical:'FIXED',paddingLeft:v.s20,paddingRight:v.s20,itemSpacing:v.s8,cornerRadius:v.r8,fills:fill(bg),strokes:fill(Style==='Primary'?'accent':'border'),strokeWeight:1,counterAxisAlignItems:'CENTER',primaryAxisAlignItems:'CENTER',opacity:State==='Disabled'?0.4:State==='Hover'?0.85:1},[txt('Create locker','Label',fg).textProp('Label')]));
}
components.Button=$fig.variants({name:'StudyLocker / Button',x:-2400,y:0},btn);
components.Nav=$fig.component({name:'StudyLocker / Navigation item',x:-2400,y:600,layoutMode:'HORIZONTAL',width:208,layoutSizingHorizontal:'FIXED',...pad(12),itemSpacing:v.s12,cornerRadius:v.r8,fills:fill('softGreen')},[txt('My lockers','Label').textProp('Label')]);
components.Badge=$fig.component({name:'StudyLocker / Label',x:-2400,y:680,layoutMode:'HORIZONTAL',paddingLeft:v.s8,paddingRight:v.s8,paddingTop:v.s4,paddingBottom:v.s4,cornerRadius:v.r8,fills:fill('softGreen')},[txt('Revision','Caption','accent').textProp('Label')]);
components.Field=$fig.component({name:'StudyLocker / Field',x:-2400,y:760,layoutMode:'VERTICAL',width:360,layoutSizingHorizontal:'FIXED',itemSpacing:v.s8},[
 txt('Locker name','Label').textProp('Label'),$fig.autoLayout({layoutMode:'HORIZONTAL',layoutSizingHorizontal:'FILL',...pad(12),cornerRadius:v.r8,fills:fill('surface'),strokes:fill('border'),strokeWeight:1},[txt('Machine Learning','Body','muted').textProp('Value')])
]);
components.Locker=$fig.component({name:'StudyLocker / Locker card',x:-2400,y:920,width:340,layoutSizingHorizontal:'FIXED',layoutMode:'VERTICAL',...pad(24),itemSpacing:v.s16,cornerRadius:v.r16,fills:fill('surface'),strokes:fill('border'),strokeWeight:1},[
 $fig.autoLayout({layoutMode:'HORIZONTAL',...pad(12),cornerRadius:v.r12,fills:fill('softGreen')},[txt('ML','Label','accent').textProp('Initials')]),
 txt('Machine Learning','Card title').textProp('Title'),txt('12 materials · 24.6 MB','Label','muted').textProp('Details'),
 $fig.autoLayout({layoutMode:'HORIZONTAL',layoutSizingHorizontal:'FILL',paddingTop:v.s16,itemSpacing:v.s8},[txt('Expires in 2 days','Label','warning').textProp('Expiry')]),
 txt('Exam notes, all in one place.','Caption','muted').textProp('Description')
]);
components.Material=$fig.component({name:'StudyLocker / Material card',x:-2400,y:1280,width:256,layoutSizingHorizontal:'FIXED',layoutMode:'VERTICAL',cornerRadius:v.r12,fills:fill('surface'),strokes:fill('border'),strokeWeight:1,clipsContent:true},[
 $fig.autoLayout({name:'Editable document preview',layoutMode:'VERTICAL',layoutSizingHorizontal:'FILL',height:160,layoutSizingVertical:'FIXED',...pad(20),itemSpacing:v.s8,fills:fill('subtle')},[
 txt('REVISION NOTES','Caption','accent').textProp('Preview label'),txt('The essentials.','Card title').textProp('Preview title'),txt('Definitions, examples, and\nthe things worth remembering.','Caption','muted'),
 ]),
 $fig.autoLayout({layoutMode:'VERTICAL',layoutSizingHorizontal:'FILL',...pad(16),itemSpacing:v.s8},[
 txt('Unit 3 — Quick revision.pdf','Label').textProp('Title'),txt('PDF · 2.4 MB','Caption','muted').textProp('Meta'),$fig.instance(components.Badge,{props:{Label:'Revision'}})
 ])
]);
await $fig.done();
// Grid variants after their creation, mirroring the supplied variant helper.
const set=components.Button.node;
set.children.forEach((node,i)=>$fig.get(node.id).set({x:(i%3)*200,y:Math.floor(i/3)*76,width:180}));
$fig.get(set.id).set({width:600,height:240});
await $fig.done();
return {page:page.id,theme:theme.id,modes:theme.variableCollection.modes,variables:Object.fromEntries(Object.entries(v).map(([k,a])=>[k,a.id])),styles:Object.fromEntries(Object.entries(styles).map(([k,a])=>[k,a.id])),components:Object.fromEntries(Object.entries(components).map(([k,a])=>[k,a.node.id]))};
