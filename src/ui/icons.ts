import { 
  Play, 
  Pause, 
  Volume2, 
  VolumeX, 
  Subtitles, 
  Settings,
  Monitor,
  PictureInPicture2,
  Maximize,
  Maximize2,
  Minimize,
  Search,
  ArrowLeft,
  RotateCcw,
  RotateCw,
  ChevronRight,
  Loader2
} from 'lucide-static';

function wrap(svg: string, fill: boolean = false) {
  // Remove hardcoded width and height so it scales in Artplayer
  let res = svg
    .replace('width="24"', 'width="100%"')
    .replace('height="24"', 'height="100%"');
  
  if (fill) {
    res = res.replace(/fill="none"/g, 'fill="currentColor"');
  }
  return res;
}

export const Icons = {
  play: wrap(Play, true),
  pause: wrap(Pause, true),
  volume: wrap(Volume2),
  mute: wrap(VolumeX),
  cc: wrap(Subtitles),
  settings: wrap(Settings),
  /*
   * Monitor was standing in for picture-in-picture, which reads as "cast" or
   * "desktop" rather than "pop the video out". lucide has the real one.
   * Monitor stays exported in case something downstream still asks for it.
   */
  pip: wrap(PictureInPicture2),
  monitor: wrap(Monitor),
  theater: wrap(Maximize2),
  fullscreen: wrap(Maximize),
  exitFullscreen: wrap(Minimize),
  search: wrap(Search),
  back: wrap(ArrowLeft),
  rewind: wrap(RotateCcw),
  forward: wrap(RotateCw),
  next: wrap(ChevronRight),
  loader: wrap(Loader2)
};
