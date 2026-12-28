import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {normalizeEmail,emailValidationMessage,signupErrorMessage} from "../src/lib/email-validation.mjs";
import {normalizeConfirmationEmail} from "../src/lib/server/confirmation-reference.mjs";
const valid=[
 ["member@gmail.com","member@gmail.com"],
 [" Member@YAHOO.COM ","member@yahoo.com"],
 ["\u00a0MEMBER@Yahoo.co.uk\u00a0","member@yahoo.co.uk"],
 ["member+club@outlook.com","member+club@outlook.com"],
 ["member@hotmail.com","member@hotmail.com"],
 ["member@icloud.com","member@icloud.com"],
 ["member@proton.me","member@proton.me"],
 ["member@aol.com","member@aol.com"],
 ["first.last@company.com.ng","first.last@company.com.ng"],
 ["o'connor@club.org","o'connor@club.org"],
 ["member@sub-domain.example.org","member@sub-domain.example.org"],
 ["member@xn--bcher-kva.example","member@xn--bcher-kva.example"]
];
for(const [input,expected] of valid){assert.equal(normalizeEmail(input),expected,input);assert.equal(normalizeConfirmationEmail(input),expected,input);}
for(const input of [null,42,"","member","member@yahoocom","member@@yahoo.com","member @yahoo.com","member@yah oo.com","member@yahoo.com\u200b","mem\u0000ber@yahoo.com","member@yahoo..com","member@-yahoo.com","member@yahoo-.com",".member@yahoo.com","member..name@yahoo.com","member.@yahoo.com","member@yahoo.com/path","a".repeat(65)+"@yahoo.com"]){assert.equal(normalizeEmail(input),null,String(input));}
assert.equal(signupErrorMessage("email_address_invalid"),emailValidationMessage);
assert.match(signupErrorMessage("email_address_not_authorized"),/email service/);
assert.match(signupErrorMessage("over_email_send_rate_limit"),/Too many requests/);
assert.equal(signupErrorMessage("user_already_exists"),signupErrorMessage(undefined));
const read=p=>readFileSync(p,"utf8");
const field=read("src/components/AccessField.tsx");
assert.match(field,/kind === "email" \? "text" : kind/);
assert.match(field,/inputMode=\{kind === "email" \? "email"/);
assert.match(field,/autoCapitalize=\{kind === "email" \? "none"/);
for(const path of ["src/app/signup/page.tsx","src/app/login/page.tsx","src/app/forgot-password/page.tsx","src/app/confirmation-renewal/page.tsx","src/components/AdminMemberInvitation.tsx","src/app/api/admin/members/invite/route.ts"]){assert.match(read(path),/normalizeEmail\(/,path);}
const signup=read("src/app/signup/page.tsx");
assert.ok(signup.indexOf("normalizeEmail(email)")<signup.indexOf("move(step + 1)"));
assert.match(signup,/email: address,/);
assert.match(signup,/signupErrorMessage\(signupError.code\)/);
assert.match(signup,/code: signupError.code, status: signupError.status/);
console.log("Provider-neutral registration, invitation and recovery email validation passed.");
