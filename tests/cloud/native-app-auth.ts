import { NATIVE_VERIFICATION_EXAMPLE } from "@vibeeasy/contracts";

/** Synthetic App journey retains bounded failure causes with exact credential redaction. */
export function nativeAppAuthScript(
  user: { email: string; password: string },
  note: string,
) {
  return (
    NATIVE_VERIFICATION_EXAMPLE.replace(
      "await p.getByRole('button',{name:'Act',exact:true}).click();\nawait p.getByRole('button',{name:'Clicked',exact:true}).waitFor();",
      `
await p.getByRole('link',{name:'Create account',exact:true}).click();
await p.getByLabel('Name',{exact:true}).fill('Native fixture');
await p.getByLabel('Email',{exact:true}).fill(${JSON.stringify(user.email)});
await p.getByLabel('Password',{exact:true}).fill(${JSON.stringify(user.password)});
await p.getByLabel('Confirm password',{exact:true}).fill(${JSON.stringify(user.password)});
phase='signup';
const signup=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/sign-up/email');
await p.getByRole('button',{name:'Create account',exact:true}).click();
eq((await signup).status(),200);
await p.getByLabel('What’s on your mind?',{exact:true}).fill(${JSON.stringify(note)});
phase='notes';
const saved=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/notes' && r.request().method()==='POST');
await p.getByRole('button',{name:'Add note',exact:true}).click();
eq((await saved).status(),201);
await p.getByText(${JSON.stringify(note)},{exact:true}).waitFor();
phase='cookie';
const cookies=await p.context().cookies();
const cookie=cookies.find(c=>c.name==='vibeeasy-app.session_token');
if(cookie) sensitive.push(cookie.value);
eq(Boolean(cookie && cookie.httpOnly && !cookie.secure && cookie.domain==='127.0.0.1'),true);
phase='signout';
const signout=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/sign-out');
await p.getByRole('button',{name:'Sign out',exact:true}).click();
eq((await signout).status(),200);
phase='signedout_privacy';
eq((await p.request.get('http://127.0.0.1:5173/api/notes')).status(),401);
await p.getByLabel('Email',{exact:true}).fill(${JSON.stringify(user.email)});
await p.getByLabel('Password',{exact:true}).fill(${JSON.stringify(user.password)});
phase='signin';
const signin=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/sign-in/email');
await p.getByRole('button',{name:'Sign in',exact:true}).click();
eq((await signin).status(),200);
await p.getByText(${JSON.stringify(note)},{exact:true}).waitFor();
phase='reload';
const restored=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/notes' && r.request().method()==='GET' && r.status()===200);
await p.reload();
eq((await restored).status(),200);
await p.getByText(${JSON.stringify(note)},{exact:true}).waitFor();`,
    )
      // Auth transitions cancel private queries. Only exact local read aborts
      // are expected; page errors and every other network failure remain fatal.
      .replace("p.on('console',m=>{if(m.type()==='error') e++});", "")
      .replace(
        "p.on('requestfailed',()=>e++);",
        "p.on('requestfailed',r=>{const u=new URL(r.url()); if(!(u.origin==='http://127.0.0.1:5173' && r.method()==='GET' && ['/api/notes','/api/auth/get-session'].includes(u.pathname) && r.failure()?.errorText==='net::ERR_ABORTED')) {e++; other=phase+'.'+r.method().toLowerCase()+'.'+r.resourceType()+'.'+(r.failure()?.errorText==='net::ERR_ABORTED'?'aborted':'failed')+'.'+(u.origin==='http://127.0.0.1:5173'?'local':'foreign')+'.'+(['/','/favicon.svg','/api/auth/sign-in/email','/api/auth/sign-up/email','/api/auth/sign-out'].indexOf(u.pathname));}});",
      )
      .replace(
        "let b,e=0;",
        `let b,e=0,phase='launch',other='none',sensitive=[${JSON.stringify(user.password)}];`,
      )
      .replace("eq(e,0);", "phase='observations'; eq(e,0);")
      .replace(
        "}catch{",
        "}catch(error){console.error('phase='+phase+' error='+(/^[A-Za-z]+$/.test(error.name)?error.name:'Error')+' other='+other+' cause='+JSON.stringify(Buffer.from(sensitive.reduce((m,v)=>m.split(v).join('[redacted]'),String(error.message))).subarray(0,1024).toString('utf8')));",
      )
  );
}
