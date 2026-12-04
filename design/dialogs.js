const state=__STATE__;
const page=await figma.getNodeByIdAsync(state.page);if(!page||page.type!=='PAGE')throw new Error('Page missing');await figma.setCurrentPageAsync(page);
const v=Object.fromEntries(Object.entries(state.variables).map(([k,id])=>[k,$fig.getVar(id)]));
const styles=Object.fromEntries(Object.entries(state.styles).map(([k,id])=>[k,$fig.getStyle(id)]));
const fill=k=>[{type:'SOLID',color:v[k]}];
const text=(s,style='Body',color='text',width=432)=>$fig.text({characters:s,textStyle:styles[style],fills:fill(color),width,textAutoResize:'HEIGHT'});
const pad=n=>({paddingTop:v['s'+n],paddingBottom:v['s'+n],paddingLeft:v['s'+n],paddingRight:v['s'+n]});
const col=(children,opts={})=>$fig.autoLayout({layoutMode:'VERTICAL',itemSpacing:v.s16,...opts},children);
const button=(label,secondary=false)=>$fig.instance(state.components.Button,{props:{Style:secondary?'Secondary':'Primary',State:'Default',Label:label}});
const field=(label,value,w)=>$fig.instance(state.components.Field,{width:w,props:{Label:label,Value:value}});
const dialogs={};let index=0;
for(const mobile of [false,true]){
 const w=mobile?342:480,inner=w-48;
 const configs=[
 ['Create locker','A home for your next exam.',[field('Locker name','Machine Learning',inner),field('Expires on','12 Dec 2026 · 6:00 PM',inner),text('Timezone: Asia/Kolkata (IST). All material inherits this expiry.','Caption','muted',inner)],'Create locker'],
 ['Rename locker','Keep your subjects easy to find.',[field('Locker name','Machine Learning',inner)],'Save changes'],
 ['Extend expiry','A little more time to study.',[field('New expiry','14 Dec 2026 · 6:00 PM',inner),text('Choose a future date and time. Timezone: Asia/Kolkata.','Caption','muted',inner)],'Save expiry'],
 ['Add or edit link','Keep a useful explanation close.',[field('Title','Neural networks explained',inner),field('Website URL','https://example.com/resource',inner),field('Label (optional)','Revision',inner)],'Save link'],
 ['Restore locker','Bring your material back.',[text('Blockchain Technology · 8 materials','Label','text',inner),field('New expiry','14 Dec 2026 · 6:00 PM',inner),text('Choose a future expiry to restore this locker.','Caption','muted',inner)],'Restore locker'],
 ['Remove material?','This action permanently removes this material.',[text('Unit 3 revision.pdf','Label','text',inner),text('Individual materials do not go to Trash. This cannot be undone.','Body','danger',inner)],'Remove permanently'],
 ['Move locker to Trash?','Your files stay recoverable for 48 hours.',[text('Machine Learning · 12 materials','Label','text',inner),text('Restore from Trash before the recovery deadline. After that, the files are permanently removed.','Body','muted',inner)],'Move to Trash'],
 ['Upload files','PDF, Word, JPG, PNG, WebP · Up to 20 MB each',[text('Unit 3 revision.pdf — Complete','Label','accent',inner),text('Formula sheet.png — Uploading 64%','Label','text',inner),text('Important questions.docx — Upload failed','Label','danger',inner),button('Retry failed upload',true),text('49.2 MB used of your 100 MB allowance.','Caption','muted',inner)],'Done'],
 ['Document preview','Unit 3 revision.pdf',[col([text('MACHINE LEARNING','Caption','accent',inner-32),text('Supervised learning','Card title','text',inner-32),text('Learn a relationship between inputs and known outputs.','Body','muted',inner-32),text('Classification → a category\nRegression → a continuous value\n\nTrain → validate → test','Body','text',inner-32)],{width:inner,...pad(16),cornerRadius:v.r8,fills:fill('subtle')}),text('PDF · 2.4 MB · Revision','Caption','muted',inner)],'Download'],
 ['Verify your email','Check your inbox to finish signing up.',[field('Verification code','Enter the code',inner),text('Clerk handles code delivery and verification.','Caption','muted',inner)],'Verify and continue'],
 ['Reset password','Get back to your study space.',[field('Email address','you@example.com',inner),text('Use the secure recovery instructions sent by Clerk.','Caption','muted',inner)],'Continue']
 ];
 for(const [title,subtitle,fields,action] of configs){
  const name=`${title} / ${mobile?'Mobile':'Desktop'}`;
  dialogs[name]=col([text(title,'Heading','text',inner),text(subtitle,'Body','muted',inner),...fields,button(action),button('Cancel',true)],{name,width:w,layoutSizingHorizontal:'FIXED',...pad(24),cornerRadius:v.r16,fills:fill('surface'),strokes:fill('border'),strokeWeight:1,x:(index%6)*560,y:13200+Math.floor(index/6)*920});index++;
 }
}
const statuses=[
 ['Empty locker','Your next exam starts here.','Upload a PDF, save a screenshot, or add a useful link.','Upload files'],
 ['Loading','Getting your materials…','Content is loading. Controls stay disabled until the request finishes.','Loading…'],
 ['No results','Nothing matched that search.','Try a different filename or remove a filter.','Clear filters'],
 ['Upload failed','That file didn’t make it.','Your other uploads are safe. Retry the failed file.','Retry upload'],
 ['Storage full','A little housekeeping first.','You have reached 100 MB, including Trash. Remove material to upload more.','Review storage'],
 ['Expired locker','This locker is now in Trash.','Restore it with a new expiry before the 48-hour deadline.','View Trash'],
 ['Empty Trash','Nothing to recover.','Expired and manually trashed lockers will appear here for 48 hours.','Back to lockers'],
 ['Session expired','Sign in to continue.','Your locker contents remain private while you are signed out.','Sign in']
];
for(const [i,[name,title,copy,action]] of statuses.entries())dialogs['State / '+name]=col([text(name.toUpperCase(),'Caption','accent',312),text(title,'Card title','text',312),text(copy,'Body','muted',312),button(action)],{name:'State / '+name,width:360,...pad(24),itemSpacing:v.s16,cornerRadius:v.r16,fills:fill('surface'),x:(i%4)*440,y:17700+Math.floor(i/4)*480});
dialogs['Mobile navigation drawer']=col([text('studylocker.','Card title','text',294),...['My lockers','Expiring soon','Trash','Settings'].map(label=>$fig.instance(state.components.Nav,{props:{Label:label},width:294})),text('49.2 MB of 100 MB used','Caption','muted',294),button('Close menu',true)],{name:'Mobile navigation drawer',width:342,...pad(24),fills:fill('surface'),x:1900,y:18200});
await $fig.done();
return {dialogs:Object.fromEntries(Object.entries(dialogs).map(([name,h])=>[name,h.node.id]))};
