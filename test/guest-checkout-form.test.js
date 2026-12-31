import assert from 'node:assert/strict';
import test from 'node:test';
import {emptyGuestCheckout,validateGuestCheckout,guestVehiclePreview} from '../src/lib/guestCheckout.js';

const vehicle={vehicleType:'sedan',vehicleMake:'Honda',vehicleModel:'Civic',vehicleColour:'Blue',licensePlate:'GUEST 12'};
const guest=(changes={})=>({email:'guest@example.invalid',acceptTerms:true,vehicle:{...vehicle},...changes});

test('guest checkout accepts email, complete vehicle and terms without name, phone, password or profile',()=>{
  const result=validateGuestCheckout(guest());
  assert.equal(result.valid,true);
  assert.deepEqual(result.errors,{});
  assert.deepEqual(Object.keys(result.guest).sort(),['acceptTerms','email','vehicle']);
  assert.equal(result.guest.email,'guest@example.invalid');
});

test('guest form normalizes contact/plate without accepting caller-selected booking ownership or authority',()=>{
  const result=validateGuestCheckout(guest({email:'  Guest@Example.Invalid  ',renter_id:'victim',guestId:'victim',
    role:'host',app_metadata:{parkshare_staff:true},vehicle:{...vehicle,licensePlate:' guest 12 ',id:'victim-car',email:'other@example.invalid'}}));
  assert.equal(result.valid,true);
  assert.equal(result.guest.email,'guest@example.invalid');
  assert.equal(result.guest.vehicle.licensePlate,'GUEST 12');
  for(const forbidden of ['renter_id','guestId','role','app_metadata'])assert.equal(Object.hasOwn(result.guest,forbidden),false);
  for(const forbidden of ['id','email'])assert.equal(Object.hasOwn(result.guest.vehicle,forbidden),false);
});

test('first-time visitors cannot advance an empty guest form or silently accept booking terms',()=>{
  const result=validateGuestCheckout(emptyGuestCheckout());
  assert.equal(result.valid,false);
  for(const field of ['email','vehicleMake','vehicleModel','vehicleColour','licensePlate','acceptTerms'])assert.ok(result.errors[field],field);
  for(const acceptTerms of [false,undefined,null,'true',1,{},[]]){
    assert.equal(validateGuestCheckout(guest({acceptTerms})).valid,false);
  }
});

test('malformed email or incomplete vehicle is rejected while vehicle body class remains optional',()=>{
  for(const email of ['',null,[],{},'missing-at','bad\r\n@example.invalid','a@<b.invalid>','x'.repeat(245)+'@example.invalid']){
    const result=validateGuestCheckout(guest({email}));
    assert.equal(result.valid,false,String(email));assert.ok(result.errors.email);
  }
  for(const field of ['vehicleMake','vehicleModel','vehicleColour','licensePlate']){
    assert.equal(validateGuestCheckout(guest({vehicle:{...vehicle,[field]:''}})).valid,false,field);
  }
  assert.equal(validateGuestCheckout(guest({vehicle:{...vehicle,vehicleType:''}})).valid,true);
  assert.equal(validateGuestCheckout(guest({vehicle:{...vehicle,vehicleType:'not-a-type'}})).valid,false);
  assert.equal(validateGuestCheckout(guest({vehicle:{...vehicle,vehicleMake:'Toyota'}})).valid,false,'make/model pair must match');
});

test('invalid top-level guest data returns form errors without throwing',()=>{
  for(const input of [undefined,null,false,1,'guest',[]]){
    let result;assert.doesNotThrow(()=>{result=validateGuestCheckout(input);});assert.equal(result.valid,false);
  }
});

test('guest vehicle preview requires a real complete vehicle and never contains contact or ownership fields',()=>{
  assert.equal(guestVehiclePreview({}),null);
  assert.equal(guestVehiclePreview({...vehicle,licensePlate:''}),null);
  const result=guestVehiclePreview({...vehicle,licensePlate:' guest 12 ',renter_id:'victim',email:'private@example.invalid'});
  assert.equal(result.licensePlate,'GUEST 12');assert.equal(result.id,'guest-checkout');
  assert.equal(Object.hasOwn(result,'renter_id'),false);assert.equal(Object.hasOwn(result,'email'),false);
});

test('independent guest forms cannot inherit another visitor\'s email, vehicle or terms selection',()=>{
  const first=emptyGuestCheckout(),second=emptyGuestCheckout();
  first.email='first@example.invalid';first.vehicle.licensePlate='FIRST 1';first.acceptTerms=true;
  assert.equal(second.email,'');assert.equal(second.vehicle.licensePlate,'');assert.equal(second.acceptTerms,false);
});
