import { R } from './shared.js';
import { F } from '../models/furniture.js';

/**
 * OneBedroom
 * Follow the reference drawing and use a non-rectangular 1-bedroom layout:
 * master bedroom top-left, bath top-right, balcony left, living center, dining and kitchen right, foyer bottom-right.
 * Units: mm; origin at top-left.
 */

const WALLS = [
  // top exterior wall (segmented, keep master window and bath top)
  [1600,-240,7000,0,'e'],
  [7240,-240,10270,0,'e'],

  // top-left master left wall and upper left beam
  [1360,0,1600,3200,'b'],

  // lower divider between master and bath, keep bedroom / bath door openings
  [1600,3200,5650,3440,'n'],
  [6550,3200,7240,3440,'b'],
  [7240,3200,7700,3440,'n'],
  [8500,3200,10270,3440,'n'],

  // vertical divider between master and bath
  [7000,0,7240,3200,'b'],

  // bath right exterior wall
  [10270,0,10510,1120,'b'],
  [10270,2200,10510,3440,'b'],

  // left jog: outer contour toward the balcony
  [1360,3200,1600,3800,'b'],
  [0,3560,1600,3800,'e'],
  [-240,3800,0,4400,'b'],
  [-240,6100,0,7650,'e'],
  [0,7650,1600,7890,'b'],

  // between balcony and living: keep the mid floor-to-ceiling / sliding opening
  [1600,3800,1840,4580,'b'],
  [1600,6480,1840,7650,'b'],

  // living-dining lower exterior wall (longer window in the middle)
  [1600,8500,3550,8740,'e'],
  [5300,8500,8350,8740,'e'],

  // right public-area jog and kitchen boundary
  [8350,3440,8590,3980,'b'],
  [8350,6900,8590,7700,'n'],
  [10270,3440,10510,7600,'e'],
  [8350,7700,10270,7940,'n'],

  // recessed foyer and bottom-right outer contour
  [8350,7700,8590,8500,'b'],
  [8350,8500,8590,9000,'b'],
  [10270,7600,10510,9000,'b'],
  [8350,9000,8450,9240,'b'],
  [9350,9000,10270,9240,'b'],
];

const WINS = [
  [3600,-240,5200,0],          // master top window
  [1360,900,1600,2500],        // master left window
  [10270,1120,10510,2200],     // bath window
  [-240,4400,0,6100],          // balcony outer window
  [3550,8500,5300,8740],       // living lower long window
];

const DOORS = [
  {name:'Master Bedroom Door',rect:[5650,3200,6550,3440],h:[5650,3200],c:[0,1],o:[1,0],len:900},
  {name:'Bath Door',rect:[7700,3200,8500,3440],h:[8500,3200],c:[0,1],o:[-1,0],len:800},
  {name:'Entry Door',rect:[8450,9000,9350,9240],h:[8450,9000],c:[1,0],o:[0,-1],len:900,entry:true},
];

const SLIDES = [
  {rect:[1600,4580,1840,6480],v:true},
];

const ROOMS = [
  {id:'master',name:'Master Bedroom',poly:R(1600,0,7000,3200),mat:'wood',at:[4300,2400]},
  {id:'bath',name:'Bathroom',poly:R(7240,0,10270,3200),mat:'antislip',at:[9000,2100]},
  {id:'balcony',name:'Balcony',poly:R(0,3800,1600,7650),mat:'walnut',at:[780,6450]},
  {id:'living',name:'Living Room',poly:[[1600,3440],[6500,3440],[6500,8500],[1600,8500]],mat:'tile800',at:[4300,6250]},
  {id:'dining',name:'Dining',poly:[[6500,3440],[8350,3440],[8350,7700],[8350,8500],[6500,8500]],mat:'tile800',at:[7400,6500]},
  {id:'kitchen',name:'Kitchen',poly:R(8590,3440,10270,7700),mat:'tile600',at:[9440,6100]},
  {id:'foyer',name:'Entry',poly:[[8590,7700],[10270,7700],[10270,9000],[8590,9000]],mat:'tile800',at:[9450,8500]},
];

const geometry = {
  complete: true,
  height: 9000,
  rooms: ROOMS,
  walls: WALLS,
  wins: WINS,
  doors: DOORS,
  slides: SLIDES,
};

export const guide = {
  name:'1 Bedroom',
  title:'1BR 1LR 1BA · Interior Design',
  enTitle:'1BR 1LR 1BA · Interior Design',
  note:'A non-rectangular 1-bedroom layout with bedroom, bath, balcony, living, dining, kitchen and foyer.',
  en:'A non-rectangular 1-bedroom layout with bedroom, bath, balcony, living, dining, kitchen and foyer.',
};

export function createFurniture() {
  return [
    // master bedroom
    F('bed','Double Bed',4100,1350,2200,2000,0,'#d4dccf'),
    F('nightstand','Nightstand',2550,520,500,420),
    F('nightstand','Nightstand',5650,520,500,420),
    F('wardrobe','Wardrobe',6460,1550,600,2300,90),
    F('desk','Desk',5840,2550,1200,550,90,'#dec79c'),
    F('chair','Chair',5360,2550,430,450,90),
    F('plant','Plant',6150,420,360,360),

    // bath
    F('shower','Shower',8750,930,1300,1300),
    F('toilet','Toilet',9850,1650,430,720),
    F('vanity','Vanity',7820,2450,760,520,90),
    F('counter','Vanity Platform',7480,1600,420,820,0),

    // balcony
    F('vanity','Laundry Sink',520,4470,620,520),
    F('washer','Washer',520,5580,620,620),
    F('plant','Balcony Plant',820,7080,760,760),

    // living room
    F('tvstand','TV Stand',2230,5900,1900,380,90),
    F('sofa','3-Seat Sofa',4930,5960,2250,920,90,'#c9c3b9'),
    F('coffeetable','Coffee Table',3650,5940,1050,1050,0,'#e8dccb'),
    F('armchair','Armchair',3600,7600,820,820,0,'#d8c8b3'),
    F('plant','Living Room Plant',5100,7700,360,360),

    // dining
    F('table','4-Seat Dining Table',7500,6100,1350,780,90,'#e2cfb4'),
    F('chair','Dining Chair',6900,5550,450,480,90),
    F('chair','Dining Chair',6900,6650,450,480,90),
    F('chair','Dining Chair',8100,5550,450,480,270),
    F('chair','Dining Chair',8100,6650,450,480,270),

    // kitchen
    F('fridge','Fridge',9850,4100,720,720),
    F('counter','Straight Kitchen Counter',9900,5850,2500,620,90),
    F('ksink','Sink',9900,5050,700,450,90),
    F('stove','Gas Stove',9900,6920,760,460,90),

    // foyer
    F('shoecab','Shoe Cabinet',9900,8460,900,350,90),
    F('plant','Entry Plant',9220,8520,300,300),
  ];
}

export default geometry;
