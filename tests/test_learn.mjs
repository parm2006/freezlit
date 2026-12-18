import assert from 'node:assert/strict';
import {
 startLearn,
 advanceLearn,
 answerErrorSeverity,
 speedScore,
 learnQuestionType,
 learnFeedbackNote,
 learnSummary
} from '../web/learn.js';
import {DAY,validateLibrary} from '../web/engine.js';
import {encodeLibrary,decodeLibrary} from '../web/storage.js';

const now=new Date(2026,10,17,12).getTime();
const cards=n=>Array.from({length:n},(_,i)=>({id:String(i),term:'Term '+i,definition:'Answer '+i,schedule:{}}));

// 1. Error severity distinguishes close typos from completely wrong or blank answers.
assert.equal(answerErrorSeverity('Answer 0','Answer 0',{type:'written',ok:true}),0);
const typoSev=answerErrorSeverity('Answr 0','Answer 0',{type:'written',ok:false});
const wrongSev=answerErrorSeverity('completely unrelated','Answer 0',{type:'written',ok:false});
const blankSev=answerErrorSeverity('','Answer 0',{type:'written',ok:false});
assert.ok(typoSev>0&&typoSev<0.5,'Close typo should have low severity: '+typoSev);
assert.ok(wrongSev>typoSev&&wrongSev>=0.8,'Unrelated answer should have high severity: '+wrongSev);
assert.equal(blankSev,1,'Blank answer should have maximum severity');
assert.match(learnFeedbackNote(false,{errorSeverity:typoSev}),/close/i);

// 2. Speed score rewards fast fluent recall and penalizes slow hesitant recall.
const fast=speedScore(1400,'Answer 0','written');
const slow=speedScore(18000,'Answer 0','written');
assert.ok(fast>1.1,'Fast recall should score above 1.1: '+fast);
assert.ok(slow<0.7,'Slow hesitant recall should score below 0.7: '+slow);
assert.match(learnFeedbackNote(true,{responseMs:1400,answerText:'Answer 0',questionType:'written'}),/Quick recall/i);
assert.match(learnFeedbackNote(true,{responseMs:18000,answerText:'Answer 0',questionType:'written'}),/hesitant/i);

// 3. Slow adoption: starts with 5 active cards and admits new cards one at a time as cards master.
const deck=cards(8);
const s=startLearn(deck,'forward',now,[],{deterministic:true});
assert.equal(s.active.length,5);
assert.equal(s.pending.length,3);
assert.equal(s.masteredCards.size,0);
assert.equal(learnQuestionType(s,s.list[0],true),'choice','Brand new card begins with recognition choice');

// Fast confident recalls master cards quickly and slowly integrate unseen cards.
let steps=0;
while(s.masteredCards.size<deck.length&&steps<100){
 const c=s.list[0];
 const qType=learnQuestionType(s,c,true);
 advanceLearn(s,true,{responseMs:1500,answerText:c.definition,questionType:qType});
 steps++;
}
assert.equal(s.masteredCards.size,deck.length,'All 8 cards should reach mastery');
assert.equal(s.pending.length,0,'All unseen cards should be integrated');

// 4. Slow hesitant recalls take more repetitions than fast fluent recalls.
const fastSession=startLearn(cards(3),'forward',now,[],{deterministic:true});
const slowSession=startLearn(cards(3),'forward',now,[],{deterministic:true});
for(let i=0;i<6;i++){
 const cf=fastSession.list[0],cs=slowSession.list[0];
 advanceLearn(fastSession,true,{responseMs:1200,answerText:cf.definition,questionType:learnQuestionType(fastSession,cf,true)});
 advanceLearn(slowSession,true,{responseMs:20000,answerText:cs.definition,questionType:learnQuestionType(slowSession,cs,true)});
}
assert.ok(fastSession.masteredCards.size>slowSession.masteredCards.size,'Fast fluent recalls should master faster than hesitant recalls');

// 5. Weak/missed cards get drilled more often than strong cards and hold back new card flood.
const drill=startLearn(cards(10),'forward',now,[],{deterministic:true});
const weakId=drill.list[0].id;
const seenCounts=Object.create(null);
for(let i=0;i<24;i++){
 const c=drill.list[0];
 seenCounts[c.id]=(seenCounts[c.id]||0)+1;
 const isTarget=c.id===weakId;
 const ok=!isTarget||seenCounts[weakId]>4;
 advanceLearn(drill,ok,{
  responseMs:isTarget?15000:1300,
  errorSeverity:ok?0:0.95,
  answerText:c.definition,
  questionType:learnQuestionType(drill,c,true)
 });
}
const otherCounts=Object.entries(seenCounts).filter(([id])=>id!==weakId).map(([,n])=>n);
assert.ok(seenCounts[weakId]>Math.max(...otherCounts),'Weak card should be drilled significantly more often than strong cards');

// 6. Close typo hurts strength less than a completely wrong answer.
const typoSess=startLearn(cards(2),'forward',now,[],{deterministic:true});
const blankSess=startLearn(cards(2),'forward',now,[],{deterministic:true});
const tId=typoSess.list[0].id,bId=blankSess.list[0].id;
advanceLearn(typoSess,true,{responseMs:1500,questionType:'choice'});
advanceLearn(blankSess,true,{responseMs:1500,questionType:'choice'});
// Force both back to the first card to compare miss severity.
typoSess.list=[typoSess.cards[0]];blankSess.list=[blankSess.cards[0]];
advanceLearn(typoSess,false,{errorSeverity:0.35,questionType:'written'});
advanceLearn(blankSess,false,{errorSeverity:1.0,questionType:'written'});
assert.ok(typoSess.stats[tId].strength>blankSess.stats[bId].strength,'Close typo should preserve more strength than blank');
assert.ok(typoSess.stats[tId].difficulty<blankSess.stats[bId].difficulty,'Blank failure should raise difficulty more than close typo');

// 7. Cross-session history seeds weakness without mutating source cards.
const scheduled=cards(250);
for(const c of scheduled){
 c.learnSchedule={forward:{box:3,due:now+7*DAY,startedAt:now,learnedAt:now,checkedAt:now}};
 c.schedule={forward:{state:'review',due:now+7*DAY,interval:7,ease:2.5,reps:4,lapses:0}};
}
const history=[
 {at:now-1000,deckId:'d',cardId:'1',direction:'forward',source:'learn',ok:false,responseMs:16000,errorSeverity:0.95},
 {at:now-500,deckId:'d',cardId:'1',direction:'forward',source:'learn',ok:false,responseMs:15000,errorSeverity:0.9}
];
const before=structuredClone(scheduled);
const seeded=startLearn(scheduled,'forward',now,history,{deterministic:true});
assert.equal(seeded.cards.length,250);
assert.equal(seeded.list[0].id,'1','Historically weak card in opening window should be prioritized first');
assert.ok(seeded.stats['1'].difficulty>seeded.stats['0'].difficulty);
assert.equal(learnSummary(seeded).weak,1);
assert.deepEqual(scheduled,before,'Learn must not mutate saved card objects or schedules');

// 8. All 250 cards can be slowly integrated and mastered with no 20-card cap.
const large=startLearn(scheduled,'forward',now,[],{deterministic:true});
let largeSteps=0;
while(large.masteredCards.size<250&&largeSteps<2000){
 const c=large.list[0];
 advanceLearn(large,true,{responseMs:1500,answerText:c.definition,questionType:learnQuestionType(large,c,true)});
 largeSteps++;
}
assert.equal(large.masteredCards.size,250,'All 250 cards should integrate and master without caps');

// 9. Suspended/buried filtering, empty deck, single-card deck, and backup compatibility.
const excluded=cards(4);excluded[0].suspended=true;excluded[1].buriedUntil=now+DAY;excluded[2].buriedUntil=now;
const filtered=startLearn(excluded,'forward',now,[],{deterministic:true});
assert.deepEqual(filtered.cards.map(c=>c.id),['2','3']);
const empty=startLearn([],'forward',now);advanceLearn(empty,true);assert.deepEqual(empty.list,[]);
const single=startLearn(cards(1),'forward',now,[],{deterministic:true});
assert.equal(learnQuestionType(single,single.list[0],true),'written');
advanceLearn(single,false,{errorSeverity:0.9});
advanceLearn(single,true,{responseMs:1500});
advanceLearn(single,true,{responseMs:1500});
assert.equal(single.masteredCards.size,1);

const library={version:1,settings:{newLimit:7,reviewLimit:200},history,decks:[{id:'deck',title:'Deck',cards:scheduled}]};
assert.deepEqual(validateLibrary(decodeLibrary(encodeLibrary(library))).decks[0].cards,scheduled);
assert.throws(()=>validateLibrary({...library,decks:[{id:'bad',title:'Bad',cards:[{...scheduled[0],learnSchedule:{forward:{box:4,due:now}}}]}]}),/Learn scheduling/);
console.log('PASS adaptive Learn: error severity, response-time fluency, slow adoption, weak-card drilling, history seeding, 250-card mastery, and backup compatibility');
