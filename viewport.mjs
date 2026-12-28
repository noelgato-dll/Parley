// Fit the workspace to the actually visible viewport rather than 100vh.
// The native keyboard may resize the visual viewport only (iOS), or both
// viewports; handle either, including panning during keyboard animation.
export function bindViewport(source){
 const root=document.documentElement, vv=window.visualViewport;
 const shell=document.getElementById('shell');
 let frame=0, idleTimer=0, base=0, orientation='', lastFocused=false;
 const touch=()=>matchMedia('(any-pointer: coarse)').matches||navigator.maxTouchPoints>0;
 function measure(){
   frame=0;
   const width=vv?.width||window.innerWidth,height=vv?.height||window.innerHeight;
   const scale=vv?.scale||1, focused=document.activeElement===source;
   if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return;
   // Never lock the layout to a zoomed viewport: retain normal page zoom.
   const zoomed=Math.abs(scale-1)>.04;
   root.toggleAttribute('data-zoomed',zoomed);
   if(zoomed){root.removeAttribute('data-compact');root.removeAttribute('data-keyboard');root.removeAttribute('data-cramped');return}
   const key=screen.orientation?.type||((screen.width>screen.height)?'landscape':'portrait');
   if(key!==orientation){base=0;orientation=key}
   const layoutHeight=Math.max(document.documentElement.clientHeight,window.innerHeight,height);
   // Keep the largest keyboard-closed height in this orientation.
   if(!focused)base=Math.max(base,height);
   else if(!lastFocused)base=Math.max(base,layoutHeight);
   lastFocused=focused;
   const lost=Math.max(base,layoutHeight)-height;
   const keyboard=focused&&(touch()||width<700)&&(lost>80||height<510);
   const compact=keyboard||height<470;
   // Clamp tiny negative offsets caused by elastic scrolling.
   const left=Math.max(0,vv?.offsetLeft||0),top=Math.max(0,vv?.offsetTop||0);
   root.style.setProperty('--vv-width',Math.floor(width)+'px');
   root.style.setProperty('--vv-height',Math.floor(height)+'px');
   root.style.setProperty('--vv-left',left+'px');
   root.style.setProperty('--vv-top',top+'px');
   root.toggleAttribute('data-compact',compact);
   root.toggleAttribute('data-keyboard',keyboard);
   root.toggleAttribute('data-cramped',compact&&height<300&&width<570);
   root.toggleAttribute('data-wide',width>=760||(compact&&width>=570));
   if(keyboard&&shell.scrollTop>0)shell.scrollTop=0;
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(measure)}
 function settle(){
   schedule();
   clearTimeout(idleTimer);
   idleTimer=setTimeout(schedule,320);
 }
 vv?.addEventListener('resize',schedule);
 vv?.addEventListener('scroll',schedule);
 window.addEventListener('resize',schedule);
 window.addEventListener('orientationchange',()=>{base=0;orientation='';settle()});
 window.addEventListener('pageshow',settle);
 document.addEventListener('focusin',settle);
 document.addEventListener('focusout',settle);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)settle()});
 document.getElementById('done').addEventListener('click',()=>{source.blur();settle()});
 measure();
}
