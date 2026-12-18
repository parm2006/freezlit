import {normalize,cardRetrievability} from './engine.js';

const WINDOW_SIZE=5;
const MASTERY_STRENGTH=0.78;
const MASTERY_STREAK=2;

const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));

function levenshtein(a,b){
 if(a===b)return 0;
 const m=a.length,n=b.length;
 if(!m)return n;
 if(!n)return m;
 const prev=new Uint16Array(n+1);
 const curr=new Uint16Array(n+1);
 for(let j=0;j<=n;j++)prev[j]=j;
 for(let i=1;i<=m;i++){
  curr[0]=i;
  const ai=a.charCodeAt(i-1);
  for(let j=1;j<=n;j++){
   const cost=ai===b.charCodeAt(j-1)?0:1;
   curr[j]=Math.min(prev[j]+1,curr[j-1]+1,prev[j-1]+cost);
  }
  prev.set(curr);
 }
 return prev[n];
}

export function answerErrorSeverity(input,answer,{type='written',ok=false}={}){
 if(ok)return 0;
 if(type==='choice')return 0.85;
 if(type==='self')return 0.9;
 const cleanedInput=normalize(input);
 if(!cleanedInput)return 1;
 const alternatives=String(answer||'').split('|').map(normalize).filter(Boolean);
 if(!alternatives.length)return 0.9;
 let bestDistanceRatio=1;
 for(const target of alternatives){
  const maxLen=Math.max(cleanedInput.length,target.length);
  const ratio=maxLen?levenshtein(cleanedInput,target)/maxLen:1;
  if(ratio<bestDistanceRatio)bestDistanceRatio=ratio;
 }
 if(bestDistanceRatio<=0.25)return Number((0.25+bestDistanceRatio).toFixed(4));
 if(bestDistanceRatio<=0.6)return Number((0.5+(bestDistanceRatio-0.25)*0.85).toFixed(4));
 return Number(clamp(0.8+(bestDistanceRatio-0.6)*0.5,0.25,1).toFixed(4));
}

export function expectedResponseMs(answerText='',type='written'){
 if(type==='choice')return 3200;
 if(type==='self')return 4500;
 const primary=String(answerText||'').split('|')[0].trim();
 return 3500+Math.min(10000,primary.length*130);
}

export function speedScore(responseMs,answerText='',type='written'){
 if(!Number.isFinite(responseMs)||responseMs<=0)return 1;
 const ms=clamp(responseMs,300,30000);
 const ratio=ms/expectedResponseMs(answerText,type);
 if(ratio<=0.75)return 1.25;
 if(ratio<=1.25)return Number((1.25-((ratio-0.75)/0.5)*0.25).toFixed(4));
 if(ratio<=2.5)return Number((1-((ratio-1.25)/1.25)*0.35).toFixed(4));
 return Number(clamp(0.65-((ratio-2.5)/2.5)*0.2,0.45,0.65).toFixed(4));
}

export function learnFeedbackNote(ok,{responseMs,errorSeverity,answerText='',questionType='written'}={}){
 if(ok){
  if(Number.isFinite(responseMs)&&responseMs>0){
   const speed=speedScore(responseMs,answerText,questionType);
   if(speed>=1.15)return 'Quick recall — spacing it out.';
   if(speed<0.72)return 'Correct, but hesitant — you’ll see this again sooner.';
  }
  return '';
 }
 if(Number.isFinite(errorSeverity)&&errorSeverity>0&&errorSeverity<=0.48)return 'Very close — check spelling.';
 return '';
}

function seedCardState(card,direction,now,cardHistory){
 let difficulty=5;
 let strength=0;
 let avgSpeed=1;
 let priorMisses=0;

 const sched=card.schedule?.[direction];
 if(sched){
  if(Number.isFinite(sched.difficulty))difficulty=clamp(sched.difficulty,1,10);
  else if(Number.isFinite(sched.ease))difficulty=clamp(11-sched.ease*2.4,1,10);
  if(sched.lapses>0)difficulty=clamp(difficulty+Math.min(2,sched.lapses*0.4),1,10);
  const r=cardRetrievability(sched,now);
  if(sched.state==='review'&&r>0.75)strength=Math.min(0.22,(r-0.75)*0.8);
 }

 if(cardHistory.length){
  const recent=cardHistory.slice(-10);
  let hits=0,severitySum=0,speedSum=0,speedCount=0;
  for(const h of recent){
   if(h.ok===true)hits++;
   else if(h.ok===false){
    priorMisses++;
    severitySum+=Number.isFinite(h.errorSeverity)?h.errorSeverity:0.85;
   }
   if(Number.isFinite(h.responseMs)&&h.responseMs>0){
    speedSum+=speedScore(h.responseMs,direction==='reverse'?card.term:card.definition,'written');
    speedCount++;
   }
  }
  const accuracy=hits/recent.length;
  if(speedCount)avgSpeed=speedSum/speedCount;
  if(accuracy<0.65){
   difficulty=clamp(difficulty+(0.65-accuracy)*4+(severitySum/recent.length)*1.5,1,10);
   strength=0;
  }else if(accuracy>=0.85&&avgSpeed>=0.95&&priorMisses===0){
   strength=Math.max(strength,0.18);
   difficulty=clamp(difficulty-0.6,1,10);
  }
 }

 return {
  strength,
  difficulty:Number(difficulty.toFixed(4)),
  stability:1.6,
  streak:0,
  attempts:0,
  hits:0,
  misses:0,
  priorMisses,
  lastStep:-Infinity,
  dueStep:0,
  lastErrorSeverity:0,
  avgSpeed:Number(avgSpeed.toFixed(4)),
  introduced:false
 };
}

function isMastered(session,card){
 const st=session.stats[card.id];
 return !!st&&st.strength>=MASTERY_STRENGTH&&st.streak>=MASTERY_STREAK;
}

function isWeak(st){
 return !!st&&((st.misses>0&&st.strength<MASTERY_STRENGTH)||(st.attempts>0&&st.avgSpeed<0.75&&st.strength<MASTERY_STRENGTH)||(st.attempts===0&&st.priorMisses>0));
}

function admitNewCards(session){
 let unmastered=session.active.filter(c=>!isMastered(session,c)).length;
 while(unmastered<WINDOW_SIZE&&session.pending.length){
  const next=session.pending.shift();
  const st=session.stats[next.id];
  st.introduced=true;
  st.dueStep=session.step;
  session.active.push(next);
  unmastered++;
 }
}

function cardUrgency(session,card){
 const st=session.stats[card.id];
 const mastered=isMastered(session,card);
 const elapsed=st.attempts===0?0:session.step-st.lastStep;
 const stability=Math.max(1,st.stability);
 const overdueSteps=session.step-st.dueStep;

 if(mastered){
  // Mastered cards stay quiet until due; while unmastered cards remain, interleave at most ~1 retention check every 5 turns.
  const hasWork=session.pending.length>0||session.active.some(c=>!isMastered(session,c));
  if(overdueSteps<0)return -2+overdueSteps/100;
  if(hasWork&&session.stepsSinceMaintenance<4)return -0.5;
  return hasWork?2.8+Math.min(0.6,(overdueSteps+1)/stability):0.65+Math.min(1.8,(overdueSteps+1)/stability);
 }

 if(st.attempts===0){
  // Introduce newly admitted cards smoothly, slightly favoring historically weaker ones.
  const priorBias=(st.difficulty-5)*0.08+(st.priorMisses>0?0.25:0);
  return 1.15+priorBias;
 }

 const r=Math.exp(-elapsed/stability);
 const weakness=(1-st.strength)*(0.85+0.09*st.difficulty);
 const missBoost=st.misses>0&&st.streak===0?(0.55+0.75*st.lastErrorSeverity):0;
 const hesitationBoost=st.avgSpeed<0.85?(0.85-st.avgSpeed)*0.9:0;
 const dueBoost=overdueSteps>=0?0.7+Math.min(1.6,(overdueSteps+1)/stability):-0.55*(1-r);
 return weakness+missBoost+hesitationBoost+dueBoost+(1-r)*0.6;
}

function pickNextCard(session){
 if(!session.active.length){session.list=[];return}
 const pool=session.active.length>1?session.active.filter(c=>c.id!==session.lastCardId):session.active;
 let best=pool[0];
 let bestScore=-Infinity;
 for(let i=0;i<pool.length;i++){
  const card=pool[i];
  // Slight deterministic tie-break favoring earlier active cards; urgency drives selection.
  const score=cardUrgency(session,card)+(session.jitter?session.jitter()*0.06:0)-i*1e-5;
  if(score>bestScore){bestScore=score;best=card}
 }
 session.list=[best];
 session.index=0;
}

export function startLearn(cards,direction,now=Date.now(),history=[],options={}){
 const available=cards.filter(c=>!c.suspended&&(!c.buriedUntil||c.buriedUntil<=now));
 const byCard=new Map();
 if(Array.isArray(history)){
  for(const h of history){
   if(!h||h.direction!==direction)continue;
   let bucket=byCard.get(h.cardId);
   if(!bucket){bucket=[];byCard.set(h.cardId,bucket)}
   bucket.push(h);
  }
 }
 const stats=Object.create(null);
 for(const card of available)stats[card.id]=seedCardState(card,direction,now,byCard.get(card.id)||[]);
 const session={
  direction,
  cards:available,
  active:[],
  pending:[...available],
  stats,
  list:[],
  index:0,
  step:0,
  stepsSinceMaintenance:0,
  lastCardId:null,
  mastered:Object.create(null),
  masteredCards:new Set(),
  attempts:0,
  hits:0,
  jitter:options.deterministic?null:Math.random
 };
 admitNewCards(session);
 pickNextCard(session);
 return session;
}

export function learnQuestionType(session,card,hasTextAnswer=true){
 if(!hasTextAnswer)return 'self';
 if(!session||session.cards.length<=1)return 'written';
 const st=session.stats?.[card.id];
 if(!st)return 'choice';
 return st.strength<0.35&&st.streak<1?'choice':'written';
}

export function learnSummary(session){
 if(!session)return {mastered:0,total:0,weak:0,unseen:0};
 let weak=0;
 for(const card of session.active||[]){
  if(isWeak(session.stats[card.id]))weak++;
 }
 return {
  mastered:session.masteredCards?.size||0,
  total:session.cards?.length||0,
  weak,
  unseen:session.pending?.length||0
 };
}

export function advanceLearn(session,ok,details={}){
 const card=session?.list?.[0];
 if(!card)return;
 const st=session.stats[card.id];
 const wasMastered=isMastered(session,card);
 const questionType=details.questionType||'written';
 const severity=ok?0:clamp(Number.isFinite(details.errorSeverity)?details.errorSeverity:0.85,0,1);
 const speed=speedScore(details.responseMs,details.answerText,questionType);

 session.step++;
 session.stepsSinceMaintenance=wasMastered?0:(session.stepsSinceMaintenance||0)+1;
 session.lastCardId=card.id;
 st.attempts++;
 st.lastStep=session.step;
 st.lastErrorSeverity=severity;
 st.avgSpeed=Number((st.attempts===1?speed:st.avgSpeed*0.65+speed*0.35).toFixed(4));

 if(ok){
  st.hits++;
  st.streak++;
  const diffFactor=1.15-(st.difficulty-1)*0.04;
  const baseGain=questionType==='choice'?0.34:0.44;
  const gain=baseGain*speed*diffFactor;
  st.strength=Number(clamp(st.strength+gain,0,1).toFixed(4));
  st.difficulty=Number(clamp(st.difficulty-(speed>=1?0.45:0.1),1,10).toFixed(4));
  const maxStability=Math.max(120,session.cards.length*4);
  st.stability=Number(Math.min(maxStability,st.stability*(1.5+0.95*speed)).toFixed(4));
  st.dueStep=session.step+Math.max(2,Math.round(st.stability));
  if(st.strength>=MASTERY_STRENGTH&&st.streak>=MASTERY_STREAK){
   session.masteredCards.add(card.id);
  }
 }else{
  st.misses++;
  st.streak=0;
  st.strength=Number(clamp(st.strength*(1-0.8*severity),0,1).toFixed(4));
  st.difficulty=Number(clamp(st.difficulty+0.35+1.15*severity,1,10).toFixed(4));
  st.stability=Number(Math.max(1.2,2.6-1.2*severity).toFixed(4));
  st.dueStep=session.step+Math.max(1,Math.round(st.stability));
  if(st.strength<0.6)session.masteredCards.delete(card.id);
 }

 session.mastered[card.id]=st.streak;
 admitNewCards(session);
 pickNextCard(session);
}
