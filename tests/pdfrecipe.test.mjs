import {parseRecipes} from '../js/pdfrecipe.js'; import assert from 'node:assert/strict'; import {test} from 'node:test';
// Made-up recipes, laid out like a PDF: [x, y, text, height]
const page=(...l)=>({height:800,items:l.map(([x,y,str,h=10])=>({str,width:str.length*5,height:h,transform:[h,0,0,h,x,y]}))});
test('one recipe',()=>{const [r,...rest]=parseRecipes([page([72,700,'NAMA KEK: LAPIS UJIAN'],[72,680,'loyang: 9x9'],[72,660,'bahan bahan :-'],[72,640,'500g'],[150,640,'butter'],[72,620,'10 biji telur'],[72,600,'CARA MEMBUAT NYA'],[72,580,'1. Pukul butter.'])]);
 assert.equal(rest.length,0); assert.deepEqual(r,{name:'LAPIS UJIAN',ingredients:'500g butter\n10 biji telur',steps:'1. Pukul butter.',note:'loyang: 9x9'})});
test('many recipes, columns, bullets and page footers',()=>{const p=(n,x)=>page([72,740,`RESEPI ${n}: KEK ${x}`],[72,700,'BAHAN-BAHAN:'],[50,680,'•'],[60,680,'500 gm butter'],[50,665,'•'],[60,665,'1 sdm ovalette'],[60,640,'BAHAGIAN BIRU'],[300,640,'BAHAGIAN PUTIH'],[50,620,'•'],[60,620,'pewarna biru'],[290,620,'•'],[300,620,'100 gm coklat'],[300,608,'dicairkan'],[200,580,'LANGKAH:'],[50,560,'•'],[60,560,'Pukul.'],[60,30,'Koleksi Ujian']);
 const r=parseRecipes([p(1,'A'),p(2,'B'),p(3,'C')]); assert.deepEqual(r.map(x=>x.name),['KEK A','KEK B','KEK C']);
 for(const x of r) assert.deepEqual([x.ingredients,x.steps],['500 gm butter\n1 sdm ovalette\n\nBAHAGIAN BIRU\npewarna biru\n\nBAHAGIAN PUTIH\n100 gm coklat dicairkan','Pukul.'])});
test('a scan has no text',()=>assert.deepEqual(parseRecipes([page()]),[]));
