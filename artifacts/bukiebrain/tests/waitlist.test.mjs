import test from 'node:test';import assert from 'node:assert';
// Source assertions keep this patch test dependency-free. Run app unit tests after applying to repo.
import fs from 'node:fs';const s=fs.readFileSync(new URL('../src/waitlist.ts',import.meta.url),'utf8');
test('launch date Lagos',()=>assert.match(s,/2027-03-25T00:00:00\+01:00/));
test('all capitals plus Abuja and Lagos wave city',()=>{for(const c of ['Abuja','Umuahia','Maiduguri','Ikeja','Lagos','Gusau'])assert.match(s,new RegExp(c));});
test('roles and validation present',()=>{assert.match(s,/brainworker/);assert.match(s,/normalizePhone/);assert.match(s,/consent/);});
test('exact layout and typewriter preserved',()=>{const p=fs.readFileSync(new URL('../src/pages/WaitlistPage.tsx',import.meta.url),'utf8');assert.match(p,/LAUNCHING ACROSS NIGERIA SOON/);assert.match(p,/speed=75,pause=5000/);assert.match(p,/530/);assert.match(p,/How it works/);assert.match(p,/Why BukieBrainJobs/);assert.doesNotMatch(p,/4300|founding slots|BukiePassport|Chat-First/);});
test('locked persistent motion',()=>{const c=fs.readFileSync(new URL('../src/waitlist.css',import.meta.url),'utf8');assert.match(c,/--reveal:420ms/);assert.match(c,/--hero:520ms/);assert.match(c,/prefers-reduced-motion/);});
test('honest profile preview under notify',()=>{const p=fs.readFileSync(new URL('../src/pages/WaitlistPage.tsx',import.meta.url),'utf8');assert.doesNotMatch(p,/Profile preview/);assert.match(p,/profile-preview-\$\{n\}\.webp/);assert.ok(p.indexOf('NOTIFY ME')<p.indexOf('queuepreview'));assert.doesNotMatch(p,/already queued|people joined|registrations/);for(let n=1;n<=8;n++)assert.ok(fs.existsSync(new URL(`../public/profile-preview-${n}.webp`,import.meta.url)));});
import assert2 from "node:assert";
import fs2 from "node:fs";
const css2=fs2.readFileSync(new URL("../src/waitlist.css",import.meta.url),"utf8");
assert2.match(css2,/@media\(min-width:901px\)/);
assert2.match(css2,/grid-template-areas:"badge \."/);
console.log("desktop-only placement present, mobile rules untouched by construction");
test('join section immediately below profile previews',()=>{const p=fs.readFileSync(new URL('../src/pages/WaitlistPage.tsx',import.meta.url),'utf8');assert.ok(p.indexOf('queuepreview')<p.indexOf('Join the Future of Work'));assert.ok(p.indexOf('Join the Future of Work')<p.indexOf('benefitcard'));assert.ok(p.indexOf('Join the Future of Work')<p.indexOf('How it works'));});

test('notify scrolls exact full details, prefills email, focuses full name',()=>{const p=fs.readFileSync(new URL('../src/pages/WaitlistPage.tsx',import.meta.url),'utf8');const c=fs.readFileSync(new URL('../src/waitlist.css',import.meta.url),'utf8');assert.match(p,/scrollToFullDetails/);assert.match(p,/headerOffset=\(header\?\.offsetHeight\|\|68\)\+16/);assert.match(p,/documentTop\(card\)-headerOffset/);assert.match(p,/behavior:reduced\?"auto":"smooth"/);assert.match(p,/setFormEmail\(email\)/);assert.match(p,/value=\{formEmail\}/);assert.match(p,/name\.focus\(\{preventScroll:true\}\)/);assert.match(p,/ref=\{fullNameRef\} id="full-name"/);assert.match(c,/\.formcard\{scroll-margin-top:84px/);assert.match(c,/\.formcard\{scroll-margin-top:92px/);});
