import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
export const dynamic = "force-dynamic";
export async function GET(){
 const user=await getChatGPTUser();
 if(!user)return Response.json({error:"Sign in required"},{status:401});
 const row=await env.DB!.prepare("SELECT data FROM workspaces WHERE user_id=?").bind(user.userId).first<{data:string}>();
 return Response.json({data:row?JSON.parse(row.data):null,name:user.displayName},{headers:{"Cache-Control":"no-store"}});
}
export async function PUT(request:Request){
 const user=await getChatGPTUser();
 if(!user)return Response.json({error:"Sign in required"},{status:401});
 const raw=await request.text();
 if(raw.length>5000000)return Response.json({error:"Question bank exceeds workspace limit"},{status:413});
 let data;try{data=JSON.parse(raw)}catch{return Response.json({error:"Invalid data"},{status:400})}
 if(!Array.isArray(data.courses)||!Array.isArray(data.questions)||!Array.isArray(data.attempts)||!Array.isArray(data.bookmarks))return Response.json({error:"Invalid workspace"},{status:400});
 await env.DB!.prepare("INSERT INTO workspaces(user_id,data,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at").bind(user.userId,raw,new Date().toISOString()).run();
 return Response.json({ok:true});
}
