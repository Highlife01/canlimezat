import test from 'node:test';import assert from 'node:assert/strict';import {minimum,validateBid,closeOutcome,publicLot} from '../lib/domain.mjs';
const lot={id:'one',mode:'auction',status:'live',sellerId:'seller',startPrice:10000,currentPrice:10000,increment:1000,bidCount:0,highestBidderId:null,endsAt:100000,hardEndsAt:120000,antiSnipeSeconds:10,version:0};
test('first bid starts at start price',()=>{assert.equal(minimum(lot),10000);assert.equal(validateBid(lot,'a',10000,50000).currentPrice,10000)});
test('seller cannot bid',()=>assert.throws(()=>validateBid(lot,'seller',10000,50000)));
test('late and lower bids rejected',()=>{assert.throws(()=>validateBid(lot,'a',10000,100000));assert.throws(()=>validateBid(lot,'a',9999,90000))});
test('next bid increases minimum and cannot self-outbid',()=>{const l={...lot,...validateBid(lot,'a',10000,50000)};assert.equal(minimum(l),11000);assert.throws(()=>validateBid(l,'a',11000,55000));assert.throws(()=>validateBid(l,'b',10000,55000));assert.equal(validateBid(l,'b',11000,55000).highestBidderId,'b')});
test('anti-sniping extends but respects cap',()=>{assert.equal(validateBid(lot,'a',10000,95000).endsAt,105000);assert.equal(validateBid({...lot,endsAt:119000},'a',10000,118000).endsAt,120000)});
test('finalize deterministic',()=>{assert.equal(closeOutcome(lot,99999),null);assert.equal(closeOutcome(lot,100000).status,'unsold');assert.deepEqual(closeOutcome({...lot,highestBidderId:'a'},100000),{status:'sold',orderId:'auction_one'})});
test('public data excludes winner id',()=>assert.equal('highestBidderId' in publicLot({...lot,highestBidderId:'a'}),false));
