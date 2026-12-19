"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Layers, FileText } from "lucide-react";

type Suggestion = { name: string; kind: "Package" | "Service"; href: string };

export function CatalogueSearch({query="",category}: {query?: string; category?: string}) {
  return <SearchBox key={JSON.stringify([query,category])} query={query} category={category}/>;
}

function SearchBox({query,category}: {query: string; category?: string}) {
  const router = useRouter();
  const id = useId();
  const [items,setItems] = useState<Suggestion[]>();
  const [value,setValue] = useState(query);
  const [open,setOpen] = useState(false);
  const [index,setIndex] = useState(-1);
  const label = category ? "Search services in this category" : "Search services and packages";
  const term = value.trim().toLowerCase();
  const matches = (items ?? []).filter(item => item.name.toLowerCase().includes(term))
    .sort((a,b) => Number(b.name.toLowerCase().startsWith(term)) - Number(a.name.toLowerCase().startsWith(term)))
    .slice(0,6);
  const expanded = open && !!term && matches.length > 0;

  async function focus() {
    setOpen(true);
    if (items) return;
    try {
      const response = await fetch("/api/v1/catalog/suggestions" + (category ? "?category="+encodeURIComponent(category) : ""));
      if (response.ok) setItems(await response.json());
    } catch {
      // Form submission still works if suggestions cannot load.
    }
  }

  function close() {
    setOpen(false);
    setIndex(-1);
  }

  return <form action="/services" role="search" className="catalogue-search relative">
    {category && <input type="hidden" name="category" value={category} />}
    <label><Search size={20}/><input type="search" name="q" id="catalogue-search" value={value}
      autoComplete="off" maxLength={100} aria-label={label} placeholder={label}
      role="combobox" aria-autocomplete="list" aria-expanded={expanded} aria-controls={expanded ? id : undefined}
      aria-activedescendant={expanded && index>=0 ? id+index : undefined}
      onFocus={focus} onBlur={close}
      onChange={e=>{setValue(e.target.value);setIndex(-1);setOpen(true)}}
      onKeyDown={e=>{
        if (e.nativeEvent.isComposing) return;
        if (e.key==="Escape" && expanded) { e.preventDefault(); close(); }
        if ((e.key==="ArrowDown" || e.key==="ArrowUp") && term && matches.length) {
          e.preventDefault();
          setOpen(true);
          const next = e.key==="ArrowDown" ? (index+1)%matches.length : index<=0 ? matches.length-1 : index-1;
          setIndex(next);
          document.getElementById(id+next)?.scrollIntoView({block:"nearest"});
        }
        if (expanded && e.key==="Enter" && matches[index]) {
          e.preventDefault();
          close();
          router.push(matches[index].href);
        }
      }}/></label>
    <button type="submit">Search</button>
    {expanded && <ul id={id} role="listbox" aria-label="Suggestions"
      className="absolute inset-x-0 top-full z-50 mt-2 max-h-[40dvh] divide-y overflow-auto rounded-xl border bg-white shadow-xl">
      {matches.map((item,i)=>{
        const Icon = item.kind==="Package" ? Layers : FileText;
        return <li key={item.href} id={id+i} role="option" aria-selected={index===i}
          onMouseDown={e=>e.preventDefault()} onClick={()=>{close();router.push(item.href)}}
          className="flex cursor-pointer items-center gap-3 px-4 py-3 text-sm font-semibold hover:bg-secondary aria-selected:bg-secondary">
          <Icon size={17} className="shrink-0"/>{item.name}
          <span className="ml-auto text-xs font-normal text-muted-foreground">{item.kind}</span>
        </li>;
      })}
    </ul>}
  </form>;
}
