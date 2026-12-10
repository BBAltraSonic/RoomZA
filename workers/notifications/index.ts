import { runNotificationSweep, type NotificationRpc } from "../../src/features/notifications/push-sweep";
import { logger } from "../../src/lib/logger";
export { pushContent } from "../../src/features/notifications/push-sweep";
function rpcFor(env:NotificationWorkerEnv):NotificationRpc{
 return (async(name:string,args:unknown={})=>{
  const response=await fetch(env.NOTIFICATION_SUPABASE_URL+"/rest/v1/rpc/"+name,{method:"POST",
   headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY,"Content-Type":"application/json"},
   body:JSON.stringify(args),signal:AbortSignal.timeout(15000),redirect:"error"});
  if(!response.ok)throw new Error("notification_rpc_"+response.status);
  return response.json();
 }) as NotificationRpc;
}
/** Same sweep as the Vercel route /api/cron/notifications/sweep; email runs in the app over the service binding. */
export async function dispatchNotifications(env:NotificationWorkerEnv){
 const {sent,failed,expired}=await runNotificationSweep({
  rpc:rpcFor(env),
  vapid:{subject:env.VAPID_SUBJECT,publicKey:env.VAPID_PUBLIC_KEY,privateKey:env.VAPID_PRIVATE_KEY},
  runEmailSweep:async()=>{
   const email=await env.APP.fetch(new Request("https://roomza.internal/api/cron/notifications/dispatch",{method:"POST",signal:AbortSignal.timeout(15000),headers:{Authorization:"Bearer "+env.CRON_SECRET}}));
   await email.body?.cancel();
   if(!email.ok)throw new Error("notification_email_"+email.status);
  },
 });
 return {sent,failed,expired};
}
/** The deposit sweep runs every fifth minute; its timed rules also run in pg_cron. */
export function shouldSweepDeposits(scheduledTime:number){return new Date(scheduledTime).getUTCMinutes()%5===0;}
/** Deposit timed rules and Paystack refunds, run by the app (docs/deposit-payments-proposal.md). */
export async function sweepDeposits(env:NotificationWorkerEnv){
 const requestId=crypto.randomUUID();
 try{
  const response=await env.APP.fetch(new Request("https://roomza.internal/api/cron/payments/sweep",{method:"POST",signal:AbortSignal.timeout(25000),headers:{Authorization:"Bearer "+env.CRON_SECRET}}));
  await response.body?.cancel();
  if(!response.ok){logger.warn("Deposit sweep unavailable",{requestId,status:response.status});return false;}
  logger.info("Deposit sweep completed",{requestId});
  return true;
 }catch{logger.warn("Deposit sweep unavailable",{requestId,code:"deposit_sweep_failed"});return false;}
}
export default {
 async scheduled(controller,env,ctx){
  if(shouldSweepDeposits(controller.scheduledTime))ctx.waitUntil(sweepDeposits(env));
  ctx.waitUntil(dispatchNotifications(env).catch(()=>{
   logger.error("Notification sweep failed",{requestId:crypto.randomUUID(),code:"dispatch_failed"});
   throw new Error("Notification dispatch failed");
  }));
 },
 async fetch(){return new Response("Not found",{status:404});},
} satisfies ExportedHandler<NotificationWorkerEnv>;
