import {readLine,findIngredient,worthCounting,amountIn} from '../js/ingredients.js'; import assert from 'node:assert/strict'; import {test} from 'node:test';
const list=['Butter','Tepung pau','Telur','Ovalette','Ice cream powder','Esen vanilla','Susu pekat','Nutella','Gula caster'].map(name=>({name,unit:name==='Telur'?'biji':'g'}));
const see=t=>{const l=readLine(t),i=l&&findIngredient(l.name,list);return l&&[i?.name,i?amountIn(l,i.unit):l.qty,worthCounting(l)]};
test('recipe lines',()=>{for(const [t,...want] of [
 ['500 gm mentega berkualiti','Butter',500,true],['260 gm tepung premium hongkong/ tepung pau','Tepung pau',260,true],['12 biji telur gred AA (855gm bersama kulit)','Telur',12,true],['740g telur (12 bj telur A)','Telur',12,true],
 ['1 sm ovellet putih / kuning','Ovalette',30,true],['150 gm tepung aiskrim vanilla','Ice cream powder',150,true],['1/2 kg pure butter','Butter',500,true],['1½ sdk esen vanilla','Esen vanilla',7.5,true],['1susu makan creammy vanila essence','Esen vanilla',15,true],
 ['50-60 gm gula castor','Gula caster',60,true],['10 biji guna whole eggs (putih & kuning)',undefined,10,false],['2 paket Nutella','Nutella',null,true],['100 gm susu tepung',undefined,100,true],['50 gm peanut butter',undefined,50,true],['150 gm coklat dicairkan dengan 50 gm butter',undefined,150,true],['100 gm butterscotch chips',undefined,100,true],['pewarna kuning telur',undefined,null,false],
 ]) assert.deepEqual(see(t),want,t); for(const t of ['BAHAGIAN BIRU','Pewarna:','']) assert.equal(readLine(t),null)});
