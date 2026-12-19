import { ArrowUpRight, Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { Art } from "@/components/Storefront";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { getSetting, SETTING_KEYS } from "@/lib/settings";
import { prisma } from "@/lib/db";
import { EnquiryForm } from "./EnquiryForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contact | AarambhGrow Advisory" };

export default async function ContactPage() {
  const [services, phone, email, address, chat, hours] = await Promise.all([
    prisma.service.findMany({where:{ status:"PUBLISHED", salePricePaise:{not:null} }, select:{id:true,name:true}, orderBy:{name:"asc"}}),
    getSetting(SETTING_KEYS.companyPhone, "+91 99987 15799"),
    getSetting(SETTING_KEYS.companyEmail, "info@aarambhgrow.in"),
    getSetting(SETTING_KEYS.companyAddress, "Silver Radiance 4, 813, Sarkhej - Gandhinagar Hwy, Gota, Ahmedabad, Gujarat 380060"),
    getSetting("company.publicWhatsapp"),
    getSetting("company.officeHours"),
  ]);
  const number = chat.replace(/\D/g, "");
  const links = [
    { title:"Call us", icon:Phone, text:phone, href:"tel:" + phone.replace(/[^+\d]/g,"") },
    ...(/^\d{8,15}$/.test(number) ? [{ title:"WhatsApp", icon:MessageCircle, text:"Start a chat →", href:"https://wa.me/"+number }] : []),
    { title:"Email us", icon:Mail, text:email, href:"mailto:"+email },
  ];
  const iconClass = "size-12 shrink-0 rounded-full bg-secondary p-3 text-primary sm:size-14";
  return (
    <>
      <SiteHeader />
      <main className="store mx-auto max-w-6xl px-4 pb-12">
        <section className="banner">
          <div>
            <h1>Let’s talk about your business</h1>
            <p className="mt-4 text-lg">Tell us what you need help with.</p>
          </div>
          <Art scene="contact" />
        </section>
        <div className="grid items-start gap-9 lg:grid-cols-[2fr_3fr] lg:gap-14">
          <section className="min-w-0 space-y-6 text-primary [overflow-wrap:anywhere]">
            <h2 className="text-3xl font-bold">Get in touch</h2>
            {links.map(({title,icon:Icon,text,href}) => (
              <a key={title} href={href} className="group flex items-center gap-4">
                <Icon className={iconClass} aria-hidden />
                <span className="border-l pl-4"><strong className="block text-lg">{title}</strong>
                  <span className="group-hover:underline">{text}</span>
                </span>
              </a>
            ))}
            <div className="flex items-start gap-4 border-t pt-6">
              <MapPin aria-hidden className={iconClass} />
              <div className="border-l pl-4">
                <h3 className="text-lg font-bold">Visit our office</h3>
                <address className="mt-1 not-italic">{address}</address>
                <a className="mt-2 inline-flex items-center gap-1 font-semibold underline underline-offset-4"
                  href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(address)} target="_blank" rel="noopener noreferrer">
                  Get directions <ArrowUpRight size={18} />
                </a>
              </div>
            </div>
            <div className="flex items-start gap-4">
              <Clock aria-hidden className={iconClass} />
              <div className="border-l pl-4">
                <h3 className="text-lg font-bold">Business hours</h3>
                <p>{hours || "Please call to confirm before visiting."}</p>
              </div>
            </div>
          </section>
          <EnquiryForm services={services} />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
