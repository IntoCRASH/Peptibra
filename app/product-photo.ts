import {products as editorial} from "./productData";

const unavailable="/product-image-unavailable.png";
const aliases:Record<string,string>={"Dual Receptor Agonist":"tirzepatide","GLP1/GIP Dual Receptor Agonist":"tirzepatide","Triple Receptor Agonist":"glp3-reta","GLP1/GIP/GCG Triple Receptor Agonist":"glp3-reta"};
export const historicalPhoto=(name:string)=>editorial.find(p=>p.slug===(aliases[name]||"")||p.name.toLowerCase()===name.toLowerCase())?.image||unavailable;
