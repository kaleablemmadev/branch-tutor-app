'use client';

import { useRef, useState } from 'react';
import { ArrowDown, LoaderCircle } from 'lucide-react';

export default function PullToRefresh({ children }: { children: React.ReactNode }) {
  const startY = useRef(0);
  const [distance, setDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  function onTouchStart(event: React.TouchEvent<HTMLDivElement>) {
    startY.current = window.scrollY <= 0 ? event.touches[0]?.clientY ?? 0 : 0;
    setDistance(0);
  }
  function onTouchMove(event: React.TouchEvent<HTMLDivElement>) {
    if (!startY.current || window.scrollY > 0 || refreshing) return;
    const delta = event.touches[0].clientY - startY.current;
    setDistance(Math.max(0, Math.min(110, delta * 0.55)));
  }
  function onTouchEnd() {
    if (distance >= 75) {
      setRefreshing(true);
      window.location.reload();
      return;
    }
    startY.current = 0;
    setDistance(0);
  }

  return (
    <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
      {distance > 8 ? <div className="fixed left-1/2 top-2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-background/95 px-3 py-2 text-xs shadow-lg" style={{ opacity: Math.min(1, distance / 55) }}>
        {refreshing ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <ArrowDown className="h-4 w-4" style={{ transform: `rotate(${distance >= 75 ? 180 : 0}deg)` }}/>}
        {distance >= 75 ? 'Release to refresh' : 'Pull to refresh'}
      </div> : null}
      {children}
    </div>
  );
}
