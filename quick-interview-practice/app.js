(()=>{const $=id=>document.getElementById(id);
const sets={
general:["Tell me a little about yourself.","Why are you interested in this position?","What are your main strengths?","Tell me about a challenge you faced and how you handled it.","Why should we consider you for this role?"],
retail:["How would you welcome and assist a customer?","What would you do if a customer was unhappy with a product?","How would you handle a busy queue?","How would you recommend a product without pressuring a customer?","What does good customer service mean to you?"],
hospitality:["Why would you like to work in hospitality or a hotel?","How would you welcome a guest who has just arrived?","What would you do if a guest complained about a service?","How do you stay polite and organized during a busy shift?","How would you work with colleagues from different departments?"],
office:["How do you organize several tasks with different deadlines?","Which office or computer tools have you used?","How do you make sure information is entered accurately?","What would you do if you noticed an error in a document?","How do you handle confidential information?"],
kitchen:["Why would you like to work in a kitchen or food service?","How do you maintain cleanliness and personal hygiene at work?","What would you do if you did not understand a preparation instruction?","How do you work safely when the kitchen is busy?","How would you respond to feedback from the kitchen lead?"],
cleaning:["What cleaning tasks or environments are you familiar with?","How do you organize your work to meet a cleaning checklist?","What precautions do you take when using cleaning products?","What would you do if you found damaged equipment or a safety hazard?","How do you check that an area is ready for use?"],
it:["Which technical tools or systems have you used?","How would you help a user who cannot explain a technical problem clearly?","What steps would you take before changing a computer setting?","How do you protect passwords and private information?","How do you keep learning about technology?"]
};
const names={general:"General interview",retail:"Retail & customer service",hospitality:"Hospitality & hotel",office:"Office & administration",kitchen:"Kitchen & food service",cleaning:"Cleaning & facilities",it:"IT & technical support"};
let questions=[],answers=[],index=0,category="general";
function draw(){const q=questions[index];$("practice-category-label").textContent=names[category];$("practice-counter").textContent="Question "+(index+1)+" of "+questions.length;$("practice-progress-bar").style.width=((index+1)/questions.length*100)+"%";$("practice-question").textContent=q;$("practice-answer").value=answers[index]||"";$("practice-back").disabled=index===0;$("practice-next").textContent=index===questions.length-1?"Finish practice":"Next question";}
function start(){category=$("practice-category").value;questions=sets[category].slice();answers=Array(questions.length).fill("");index=0;$("practice-start").style.display="none";$("practice-finish").style.display="none";$("practice-session").style.display="block";draw();}
$("practice-begin").addEventListener("click",start);
$("practice-answer").addEventListener("input",e=>{answers[index]=e.target.value});
$("practice-back").addEventListener("click",()=>{answers[index]=$("practice-answer").value;if(index>0){index--;draw()}});
$("practice-next").addEventListener("click",()=>{answers[index]=$("practice-answer").value;if(index<questions.length-1){index++;draw()}else{$("practice-session").style.display="none";$("practice-finish").style.display="block"}});
$("practice-review").addEventListener("click",()=>{index=0;$("practice-finish").style.display="none";$("practice-session").style.display="block";draw()});
$("practice-again").addEventListener("click",start);
})();