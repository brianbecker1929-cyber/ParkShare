import {validateBookingVehicle} from './bookingVehicle.js';

export function emptyGuestCheckout() {
  return {name:'',email:'',acceptTerms:false,vehicle:{vehicleType:'',vehicleMake:'',vehicleModel:'',vehicleColour:'',licensePlate:''}};
}

// This is form validation only. The server repeats validation and owns the
// guest identity, accepted quote and reservation; no guest ID is client chosen.
export function validateGuestCheckout(input = {}, {requireTerms = true,requireName = false} = {}) {
  input=input && typeof input==='object' && !Array.isArray(input) ? input : {};
  const email=typeof input.email==='string' ? input.email.trim().toLowerCase() : '';
  const name=typeof input.name==='string'?input.name.trim():'';
  const vehicleResult=validateBookingVehicle(input.vehicle);
  const errors={...vehicleResult.errors};
  if(requireName&&(!name||name.length>120||/[\x00-\x1f\x7f-\x9f\u2028\u2029]/.test(name)))errors.name='Enter your full name for the booking agreement and receipt.';
  if(email.length>254 || !/^[^\s@\x00-\x1f<>]+@[^\s@\x00-\x1f<>]+\.[^\s@\x00-\x1f<>]+$/.test(email)) errors.email='Enter your email for the receipt and secure booking link.';
  if(requireTerms && input.acceptTerms!==true) errors.acceptTerms='Please agree to the booking terms before continuing.';
  return {valid:Object.keys(errors).length===0,errors,guest:{...(requireName?{name}:{}),email,vehicle:vehicleResult.vehicle,acceptTerms:input.acceptTerms===true}};
}

export function guestVehiclePreview(vehicle) {
  const result=validateBookingVehicle(vehicle);
  return result.valid ? {...result.vehicle,id:'guest-checkout',label:'Vehicle for this booking'} : null;
}
