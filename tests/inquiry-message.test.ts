import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inquiryCrmMessage,validatePublicInquiry} from '../src/content/inquiry.ts';
test('CRM keeps the meeting proposal and guide request without treating them as a booking',()=>{
 const input=validatePublicInquiry({name:'Local Test',email:'test@example.invalid',message:'Unser ursprünglicher Text.',meetingDate:'2027-02-14T10:30',meetingType:'online',weddingGuide:true});
 const result=inquiryCrmMessage(input);
 assert.match(result,/Unser ursprünglicher Text\./);
 assert.match(result,/Wedding Guide gewünscht/);
 assert.match(result,/2027-02-14 10:30 · Online/);
 assert.match(result,/noch nicht bestätigt/);
});
test('legacy enquiries without meeting data retain their exact message',()=>{
 const input=validatePublicInquiry({name:'Local Test',email:'test@example.invalid',message:'Nur eine Frage.'});
 assert.equal(inquiryCrmMessage(input),input.message);
 assert.match(inquiryCrmMessage({...input,meetingType:'vor-ort'}),/Vor Ort/);
});
