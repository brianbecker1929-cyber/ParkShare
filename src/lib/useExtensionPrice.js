import {useEffect,useMemo,useState} from 'react';

// The reviewed price belongs to this account, booking and duration only.
export function useExtensionPrice({supabase,userId,bookingId,addedHours,isContextCurrent}) {
  const [result,setResult]=useState(null);
  const key=`${userId || ''}:${bookingId}:${addedHours}`;
  const owner=useMemo(()=>({}),[key,supabase,isContextCurrent]);
  useEffect(()=>{
    let active=true;
    const controller=new AbortController(),requestId=crypto.randomUUID();
    (async()=>{
      try{
        const {data,error}=await supabase.auth.getSession();
        if(!active || !isContextCurrent())return;
        if(error || !data?.session?.access_token || data.session.user?.id!==userId)throw new Error('Sign in again to review additional time.');
        const response=await fetch('/api/create-extend-session',{method:'POST',cache:'no-store',signal:controller.signal,
          headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session.access_token}`},
          body:JSON.stringify({bookingId:Number(bookingId),addedHours,preview:true})});
        const quote=await response.json();
        if(!active || !isContextCurrent())return;
        if(!response.ok || !Number.isSafeInteger(quote.totalCents) || quote.totalCents<0
          || !Number.isSafeInteger(quote.subtotalCents) || !Number.isSafeInteger(quote.serviceFeeCents)
          || quote.subtotalCents<0 || quote.serviceFeeCents<0 || quote.totalCents!==quote.subtotalCents+quote.serviceFeeCents)
          throw new Error(quote.error || 'Additional-time price unavailable.');
        const latest=await supabase.auth.getSession();
        if(!active || !isContextCurrent())return;
        if(latest.error || latest.data?.session?.user?.id!==userId)throw new Error('Your account changed. Reopen the booking to review additional time.');
        setResult({owner,quote:{hours:addedHours,...quote},requestId,error:''});
      }catch(error){if(active && isContextCurrent())setResult({owner,quote:null,requestId,error:error.message});}
    })();
    return ()=>{active=false;controller.abort();};
  },[supabase,userId,bookingId,addedHours,isContextCurrent,owner]);
  return result?.owner===owner ? {pricePreview:result.quote,requestId:result.requestId,priceError:result.error}
    : {pricePreview:null,requestId:null,priceError:''};
}
