async function startPlan(plan,currency){
 const status=document.querySelector('#billing-status');
 if(status)status.textContent='Preparing '+plan+' checkout…';
 try{
  const r=await fetch('/api/billing/order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({plan,currency})});
  if(!r.ok)throw Error('Premium checkout is not configured yet.');
  const order=await r.json();
  if(order.provider==='youpi'){
   if(!order.checkout_url)throw Error('YOUPI checkout setup is incomplete.');
   window.location.assign(order.checkout_url);
   return;
  }
  if(!order.key_id||!order.order_id)throw Error('Premium payment setup is incomplete.');
  if(!window.Razorpay){const s=document.createElement('script');s.src='https://checkout.razorpay.com/v1/checkout.js';await new Promise((ok,no)=>{s.onload=ok;s.onerror=no;document.head.append(s)})}
  new Razorpay({key:order.key_id,order_id:order.order_id,amount:order.amount,currency:order.currency||currency,name:'SAQVEN',description:plan+' plan',handler:()=>{if(status)status.textContent='Payment received. Your plan will activate after verification.'}}).open();
 }catch(e){if(status)status.textContent=e.message}
}
