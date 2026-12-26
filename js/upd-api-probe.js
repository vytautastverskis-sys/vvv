(function(){
  "use strict";
  const button=document.getElementById("upd-api-probe");
  const status=document.getElementById("upd-api-probe-status");
  if(!button||!status)return;
  const stages={configuration:"Patikrink keturis UPD raktų nustatymus.",owner_configuration:"Supabase trūksta UPD_ALLOWED_USER_ID (tavo paskyros UUID).",owner:"Šis bandymas galimas tik savininkui.",signin:"Prisijunk prie debesies.",oauth:"EMA prisijungimas",product:"Preparato gavimas",documents:"Dokumentų sąrašas",pdf:"PDF gavimas",origin:"Nepatvirtintas programos adresas",server:"Serverio klaida"};
  const reasons={no_current_lt_document_on_page:"Šiame atsakyme nerasta galiojančio lietuviško dokumento.",no_lt_pdf_attachment:"Nerasta lietuviško PDF priedo.",unexpected_bundle:"Netikėtas dokumentų atsakymas.",unexpected_product:"Netikėtas preparato atsakymas.",unexpected_document:"Netikėtas dokumento atsakymas.",invalid_token:"Netinkamas OAuth atsakymas.",size:"Atsakymas per didelis.",invalid_pdf:"Netinkamas PDF.",connection_or_format:"Ryšio arba atsakymo formato klaida."};
  button.addEventListener("click",async()=>{
    button.disabled=true;
    status.textContent="Tikrinama oficiali EMA UPD jungtis…";
    try{
      const sb=window.vetSupabase;
      if(!sb){status.textContent="Debesies jungtis nepasiekiama.";return;}
      const {data:session}=await sb.auth.getSession();
      if(!session?.session?.user){status.textContent="Pirmiausia prisijunk prie debesies.";return;}
      const {data,error}=await sb.functions.invoke("upd-api-probe",{body:{probe:true}});
      if(error){status.textContent="Bandymas nepavyko (Supabase HTTP "+(error.context?.status||"ryšio klaida")+").";return;}
      const parts=[];
      if(data?.stage==="owner_configuration") parts.push("Tavo paskyros UUID: "+session.session.user.id);
      if(data?.oauth)parts.push("OAuth: veikia");
      if(data?.product)parts.push("MULTIVIT–MINERAL: gautas");
      if(Number.isInteger(data?.documents))parts.push("Dokumentai šiame atsakyme: "+data.documents);
      if(data?.ok)parts.push("Lietuviškas PDF gautas ("+Math.round(data.pdfBytes/1024)+" KB).");
      else parts.push((stages[data?.stage]||"UPD bandymas nepavyko")+(Number.isInteger(data?.http)?" – HTTP "+data.http:"")+(reasons[data?.reason]?" – "+reasons[data.reason]:""));
      status.textContent=parts.join(" • ")+" Apskaitos duomenys nepakeisti.";
    }catch{status.textContent="Ryšio klaida. Apskaitos duomenys nepakeisti.";}
    finally{button.disabled=false;}
  });
})();
