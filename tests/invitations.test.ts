import test from "node:test";
import assert from "node:assert/strict";
import {inviteCode,inviteLink,inviteMessage,whatsappLink,canPlan,canFinance} from "../src/invitations.ts";
const code="ae212521-aacc-420b-8dc6-211f1fe10001";
test("invitation tokens are normalized and extracted from a private HTTPS fragment",()=>{
  assert.equal(inviteCode(code.toUpperCase()),code);
  assert.equal(inviteCode(inviteLink("https://example.invalid",code)),code);
  for(const value of ["garbage","https://example.invalid/?invite="+code,"javascript:alert(1)","https://example.invalid/#invite=bad"])assert.equal(inviteCode(value),"");
});
test("WhatsApp sharing preserves role and private link with URL encoding",()=>{
  const message=inviteMessage("https://example.invalid","OneSide & Friends","treasurer",code);
  const link=new URL(whatsappLink(message));
  assert.equal(link.origin,"https://wa.me");
  assert.equal(link.searchParams.get("text"),message);
  assert.match(message,/Treasurer/);
  assert.ok(message.includes("#invite="+code));
});
test("role permissions distinguish planning and finance",()=>{
  assert.equal(canPlan("owner"),true);assert.equal(canFinance("owner"),true);
  assert.equal(canPlan("manager"),true);assert.equal(canFinance("manager"),false);
  assert.equal(canPlan("treasurer"),false);assert.equal(canFinance("treasurer"),true);
});
