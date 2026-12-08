"use client";
import {useRef,useState,type ReactNode} from "react";
import Link from "next/link";
import {Bell,ChevronDown,ChevronRight,ChevronsUpDown,LogOut,Menu,Moon,PanelLeftClose,PanelLeftOpen,Search,Settings,Sun,UserRound,X,type LucideIcon} from "lucide-react";
import {Brand,useTheme} from "./chrome";
import type {Row,User} from "./api";

type Item<T>={label:T;icon:LucideIcon};
type Props<T extends string>={user:User;items:Item<T>[];active:T;onChange:(tab:T)=>void;logout:()=>void;notifications:Row[];children:ReactNode};
export function WorkspaceShell<T extends string>({user,items,active,onChange,logout,notifications,children}:Props<T>){
  const [collapsed,setCollapsed]=useState(false);
  const [search,setSearch]=useState("");
  const [closedGroups,setClosedGroups]=useState<string[]>([]);
  const [popup,setPopup]=useState<"search"|"notifications"|"profile"|null>(null);
  const drawer=useRef<HTMLDialogElement>(null);
  const {dark,toggle}=useTheme();
  const initials=user.name.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join("").toUpperCase();
  const select=(name:T)=>{onChange(name);setPopup(null);setSearch("");drawer.current?.close();};
  const matches=items.filter(({label})=>label.toLowerCase().includes(search.toLowerCase().trim()));
  const groups=[
    {name:"Workspace",items:items.filter(({label})=>label==="Overview")},
    {name:user.role==="student"?"Learning":user.role==="parent"?"Family":"Management",items:items.filter(({label})=>!["Overview","Notifications","Profile","Settings"].includes(label))},
    {name:"Account",items:items.filter(({label})=>["Notifications","Profile","Settings"].includes(label))}
  ];
  function navigation(mobile=false){
    const mini=collapsed&&!mobile;
    return <><div className="workspace-brand"><Brand compact={mini}/>{mobile&&<button type="button" className="workspace-icon" aria-label="Close navigation" onClick={()=>drawer.current?.close()}><X size={19}/></button>}</div>
      <div className="workspace-nav-groups">{groups.map(group=><div className="workspace-group" key={group.name}>{!mini&&<button className="workspace-group-toggle" aria-expanded={!closedGroups.includes(group.name)} onClick={()=>setClosedGroups(previous=>previous.includes(group.name)?previous.filter(name=>name!==group.name):[...previous,group.name])}>{group.name}<ChevronDown size={13}/></button>}{(mini||!closedGroups.includes(group.name))&&group.items.map(({label,icon:Icon})=><button key={label} className={active===label?"workspace-link current":"workspace-link"} aria-label={label} aria-current={active===label?"page":undefined} title={mini?label:undefined} onClick={()=>select(label)}><Icon size={18}/>{!mini&&<span>{label}</span>}</button>)}</div>)}</div>
      <div className="workspace-sidebar-footer"><button className="workspace-link workspace-account" onClick={()=>select("Profile" as T)} aria-label="Open profile"><span className="workspace-avatar">{initials}</span>{!mini&&<><span className="workspace-account-text"><strong>{user.name}</strong><small>{user.role==="admin"?"Administrator":user.role}</small></span><ChevronsUpDown size={15}/></>}</button><button className="workspace-link" onClick={logout} aria-label="Log out" title={mini?"Log out":undefined}><LogOut size={17}/>{!mini&&<span>Log out</span>}</button></div></>;
  }
  return <div className={"workspace-shell"+(collapsed?" is-collapsed":"")}>
    <nav className="workspace-sidebar" aria-label="Dashboard navigation">{navigation()}</nav>
    <dialog ref={drawer} className="workspace-drawer" aria-label="Dashboard navigation" onClick={e=>{if(e.target===e.currentTarget)drawer.current?.close();}}><nav aria-label="Mobile dashboard navigation">{navigation(true)}</nav></dialog>
    <div className="workspace-body" onKeyDown={e=>{if(e.key==="Escape")setPopup(null);}}>
      <header className="workspace-header"><div className="workspace-crumbs"><button className="workspace-icon desktop-toggle" title={collapsed?"Expand sidebar":"Collapse sidebar"} aria-label={collapsed?"Expand sidebar":"Collapse sidebar"} aria-expanded={!collapsed} onClick={()=>setCollapsed(!collapsed)}>{collapsed?<PanelLeftOpen size={20}/>:<PanelLeftClose size={20}/>}</button><button className="workspace-icon mobile-toggle" aria-label="Open dashboard navigation" onClick={()=>drawer.current?.showModal()}><Menu size={21}/></button><span className="crumb-root">Workspace</span><ChevronRight size={14} className="crumb-root"/><strong>{active}</strong></div>
      <div className="workspace-tools">
        <div className="workspace-popover-anchor"><button className="workspace-search-trigger" aria-expanded={popup==="search"} aria-label="Search workspace" onClick={()=>setPopup(popup==="search"?null:"search")}><Search size={17}/><span>Find a page</span></button>{popup==="search"&&<div className="workspace-popover search-popover"><label className="field">Search workspace<input autoFocus value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search pages…" onKeyDown={e=>{if(e.key==="Enter"&&matches[0])select(matches[0].label);}}/></label>{matches.length?matches.map(({label,icon:Icon})=><button className="workspace-popover-item" key={label} onClick={()=>select(label)}><Icon size={16}/>{label}</button>):<p>No pages match your search.</p>}<Link className="workspace-popover-item" href={"/courses"+(search?"?q="+encodeURIComponent(search):"")}>Search course catalog <ChevronRight size={15}/></Link></div>}</div>
        <button className="workspace-icon" aria-label="Toggle color theme" aria-pressed={dark} onClick={toggle}>{dark?<Sun size={19}/>:<Moon size={19}/>}</button>
        <div className="workspace-popover-anchor"><button className="workspace-icon notification-trigger" aria-label="Notifications" aria-expanded={popup==="notifications"} onClick={()=>setPopup(popup==="notifications"?null:"notifications")}><Bell size={20}/>{notifications.length>0&&<i/>}</button>{popup==="notifications"&&<div className="workspace-popover"><h3>Notifications</h3>{notifications.length?notifications.slice(0,4).map(row=><div className="notification-preview" key={row.id}><strong>{String(row.title??"Update")}</strong><p>{String(row.message??"")}</p></div>):<p>You’re all caught up.</p>}<button className="workspace-popover-item" onClick={()=>select("Notifications" as T)}>View notifications <ChevronRight size={15}/></button></div>}</div>
        <div className="workspace-popover-anchor"><button className="workspace-profile" aria-label="Account menu" aria-expanded={popup==="profile"} onClick={()=>setPopup(popup==="profile"?null:"profile")}><span className="workspace-avatar">{initials}</span><ChevronDown size={14}/></button>{popup==="profile"&&<div className="workspace-popover"><h3>{user.name}</h3><p className="workspace-email">{user.email}</p><button className="workspace-popover-item" onClick={()=>select("Profile" as T)}><UserRound size={16}/>Profile</button><button className="workspace-popover-item" onClick={()=>select("Settings" as T)}><Settings size={16}/>Settings</button><button className="workspace-popover-item" onClick={logout}><LogOut size={16}/>Log out</button></div>}</div>
      </div></header>
      {popup&&<button type="button" aria-label="Close menu" tabIndex={-1} className="popover-dismiss" onClick={()=>setPopup(null)}/>}
      {children}
    </div>
  </div>;
}
