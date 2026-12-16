import {start} from '../../gptchan/viewer/player.js'
import {fabric} from './fabric.js'
import {dressMaterial as sunlight} from './sunlight.js'
import {garment} from './garment.js'

function dressMaterial(m){
  fabric(m)
  sunlight(m)
}

start({garment, dressMaterial})
