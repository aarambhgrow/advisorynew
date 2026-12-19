import Image from "next/image";
import Link from "next/link";
import { Factory, Store, ShoppingCart, Shirt, Laptop, Warehouse, Truck, HeartPulse, HardHat, GraduationCap, Flower, Tractor } from "lucide-react";
import preview0 from "../../design-previews/colours/homepage-minimal.png";
import preview1 from "../../design-previews/minimal/services.png";
import preview2 from "../../design-previews/minimal/packages.png";
import preview3 from "../../design-previews/minimal/cart.png";
import preview4 from "../../design-previews/minimal/contact.png";
import preview5 from "../../design-previews/minimal/login.png";

// Display only the illustration region of each local reference.
const scenes = {
  "home": [preview0,222,36,196,179,420,630],
  "services": [preview1,154,19,99,53,260,173],
  "packages": [preview2,137,24,121,60,260,390],
  "street": [preview3,164,17,94,25,260,173],
  "contact": [preview4,124,23,135,120,260,173],
  "login": [preview5,4,30,129,129,260,173],
  "register": [preview5,4,30,129,129,260,173],
  "forgot-password": [preview5,4,30,129,129,260,173],
  "reset-password": [preview5,4,30,129,129,260,173],
  "restaurant": [preview2,137,24,121,60,260,390],
} as const;

export function Art({scene}: {scene: keyof typeof scenes}) {
  const [src,x,y,width,height,fullWidth,fullHeight] = scenes[scene];
  return <div aria-hidden="true" className="art" style={{aspectRatio: width / height}}>
    <Image src={src} alt="" priority={scene === "home"} sizes="1100px"
      style={{position:"absolute", maxWidth:"none", width:fullWidth/width*100+"%", height:fullHeight/height*100+"%", left:-x/width*100+"%", top:-y/height*100+"%"}} />
  </div>;
}

export { CatalogueSearch } from "./CatalogueSearch";

const icons: Record<string,typeof Store> = {
  "food-manufacturing": Factory, "restaurant-cloud-kitchen": Store, "ecommerce-d2c": ShoppingCart,
  "textile-apparel": Shirt, "it-software-agency": Laptop, "industrial-manufacturing": Warehouse,
  "trading-distribution": Truck, "healthcare-pharmacy": HeartPulse, "construction-contractors": HardHat,
  "education-training": GraduationCap, "cosmetics-beauty": Flower, "agriculture-agribusiness": Tractor,
};

export function IndustryGrid({industries}: {industries: {slug:string; name:string; description:string | null}[]}) {
  return <div className="industry-grid">
    {industries.map(industry => {
      const Icon = icons[industry.slug] ?? Store;
      return <Link key={industry.slug} href={`/packages/${industry.slug}`}>
        <Icon size={46} strokeWidth={1.5} aria-hidden />
        <h3>{industry.name}</h3>
        <p>{industry.description}</p>
      </Link>;
    })}
  </div>;
}

