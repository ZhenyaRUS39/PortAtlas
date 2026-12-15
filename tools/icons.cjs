const icons=require('lucide'), fs=require('node:fs');
const names='Anchor Camera MapPinned PanelTop FileSearch LibraryBig DraftingCompass Archive ArrowDown ArrowLeft ArrowRight ArrowUp ArrowUpRight BookOpen Check ChevronDown ChevronLeft ChevronRight ChevronUp ChevronsUpDown CircleAlert Clock Clock3 Compass Copy Earth Expand ExternalLink File FileChartColumn FileImage FileSpreadsheet FileText Folder FolderCheck FolderOpen FolderTree Globe Grid2X2 HardDrive Heart History House Image Images Info Languages LayoutGrid List ListTree LocateFixed Map MapPin Maximize Maximize2 Menu Minimize Minus Move MoveLeft Navigation PanelLeft PanelLeftClose PanelLeftOpen PanelRight Plus Play Pause RefreshCw RotateCw Search Settings2 Ship ShipWheel SlidersHorizontal Star Table2 Telescope TextSearch Undo2 Waves X ZoomIn ZoomOut'.split(' ');
const symbols={};
for(const name of names){
  if(!icons[name])throw Error(name);
  symbols[name]=icons[name].map(([tag,attr])=>'<'+tag+' '+Object.entries(attr).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('');
}
fs.writeFileSync('.local/icons.js','const icons='+JSON.stringify(symbols));

