import { Search, MessagesSquare, Bot, CircleHelp, Moon, Sun, Settings, SquarePen, ChevronLeft, PanelRight,
  X, SendHorizontal, Pin, PinOff, Check, CheckCheck, Plus, Users, LockKeyhole, ArrowRight, RefreshCw, Copy,
  Reply, Download, StopCircle, MessageCircle, Monitor, FolderOpen, Database, Plug, EyeOff, Eye, TriangleAlert, Pencil,
  ChevronRight, UserRound, FileText, ArrowUp, ArrowDown, ShieldCheck, CircleCheck, BookOpen, Laptop, Smartphone, Trash2, Paperclip, Image } from 'lucide'

const icons={Search,MessagesSquare,Bot,CircleHelp,Moon,Sun,Settings,SquarePen,ChevronLeft,PanelRight,
  X,SendHorizontal,Pin,PinOff,Check,CheckCheck,Plus,Users,LockKeyhole,ArrowRight,RefreshCw,Copy,Reply,Download,
  StopCircle,MessageCircle,Monitor,FolderOpen,Database,Plug,EyeOff,Eye,TriangleAlert,Pencil,ChevronRight,UserRound,
  FileText,ArrowUp,ArrowDown,ShieldCheck,CircleCheck,BookOpen,Laptop,Smartphone,Trash2,Paperclip,Image}
export function icon(name,size=19) {
  const children=icons[name][2].map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${children}</svg>`
}
export const image=(name,cls='')=>`<img class="${cls}" src="../ui/kit/${name}.png" alt="">`
export const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const palette={
  pickle:['#ecfb97','#9acb35','#598c24'],muse:['#ffbcdf','#ea6bb0','#a24fa7'],other:['#ffdd91','#efa443','#c56721'],
  duet:['#ffd9c7','#dd8467','#9c4c34'],dots:['#d9dfe8','#8692a6','#454f61'],
  codex:['#a8d9ff','#458df7','#2154bd'],claude:['#ffd4ab','#fa8a59','#c44c30'],
  agy:['#b3f8dc','#31be95','#148866'],gemini:['#dfceff','#a084f9','#6242c8'],api:['#ffe493','#f7bc32','#bc7425']
}
// 에이전트마다 눈 모양과 점토 색을 다르게 만든다.
export function bot(code) {
  const [light,mid,dark]=palette[code]||palette.api
  return `<span class="bot ${code}" style="--light:${light};--middle:${mid};--dark:${dark}" aria-hidden="true"><span class="antenna"></span><span class="ears"></span><span class="head"><span class="visor"><i></i><i></i><b></b></span></span></span>`
}
export function face(person,size='') {
  if(!person)return ''
  return `<span class="face ${size} avatar-${person.code}">${person.code==='park'?image('park-2'):person.code==='me'?icon('UserRound',20):bot(person.code)}</span>`
}
export function twins(a,b) {
  return `<span class="twins">${face(a)}${face(b)}</span>`
}
export function art() {
  return `<div class="art" aria-hidden="true">
     <span class="orbit left">${bot('codex')}</span>
     <span class="orbit right">${bot('claude')}</span>
     <i class="spark one"></i><i class="spark two"></i><i class="spark three"></i>
     ${image('park-7','character')}
     ${image('icon-chat','float-chat')}
  </div>`
}
