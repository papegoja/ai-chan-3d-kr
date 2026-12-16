import assert from 'node:assert/strict'
import test from 'node:test'
import {Float32BufferAttribute} from 'three'
import {contact} from '../characters/geminichan/model/contact.mjs'

function swatch(name,piece,z){
  const point=new Float32BufferAttribute([-.002,-.002,z,.002,-.002,z,0,.002,z],3)
  return {
    mesh:0, name, extras:{piece}, POSITION:point,
    indices:{array:[0,1,2]},
    COLOR_0:new Float32BufferAttribute(Array(3).fill([1,1,1,.75]).flat(),4),
    NORMAL:new Float32BufferAttribute([0,0,1,0,0,1,0,0,1],3)
  }
}

function sample(name,piece,z){
  const base=swatch('Front','blouse',0)
  const layer=swatch(name,piece,z)
  contact({glb:{materials:[{extras:{finish:'Cotton'}}]},tag:'claude',
    keep:[base,layer],prim:()=>({material:0}),attr:(node,key)=>node[key]})
  return base.COLOR_0
}

test('옷감이 겹치는 안쪽만 어두워지고 투명도는 유지된다',()=>{
  const flat=swatch('Front','blouse',0).COLOR_0.array
  for(const z of [-.002,0,.017])assert.deepEqual(sample('Lapels','vest',z).array,flat)
  for(const [name,piece] of [['Book','book'],['Left sleeve','sleeve']])
    assert.deepEqual(sample(name,piece,.002).array,flat)
  const near=sample('Lapels','vest',.002),far=sample('Lapels','vest',.009)
  for(let i=0;i<3;i++){
    assert(near.getY(i)>.5&&near.getY(i)<far.getY(i)&&far.getY(i)<1)
    assert(near.getX(i)>near.getY(i))
    assert.equal(near.getW(i),.75)
  }
})
