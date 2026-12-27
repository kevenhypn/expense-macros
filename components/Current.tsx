import { memo } from "react";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

// The curves share a horizon. The change in spacing gives the folds their highlights.
const lines = Array.from({ length: 39 }, (_, i) => {
  const t = i / 38;
  return `M -12 ${120 + 52*t} C 109 ${68 + 72*t}, 161 ${206 - 133*t}, 247 ${90 + 24*t} S 365 ${5 - 79*t}, 460 ${18 + 79*t}`;
});
const fold = Array.from({ length: 29 }, (_, i) => {
  const t = i / 28;
  return `M 12 ${205 - t*70} C 102 ${194 - t*49}, 163 ${72 + t*97}, 257 ${121 - t*54} S 369 ${62 + t*103}, 465 ${-30 + t*125}`;
});

export const Current = memo(function Current(){
  return <Svg width="100%" height="100%" viewBox="0 0 400 220" preserveAspectRatio="none" pointerEvents="none" accessible={false} aria-hidden>
    <Defs>
      <LinearGradient id="sky" x1="0%" y1="100%" x2="96%" y2="0%">
        <Stop offset="0%" stopColor="#153bc9"/><Stop offset="56%" stopColor="#2c54ed"/><Stop offset="100%" stopColor="#5273fa"/>
      </LinearGradient>
      <LinearGradient id="light" x1="40%" y1="0%" x2="100%" y2="30%">
        <Stop offset="0%" stopColor="#adcaff" stopOpacity={0}/><Stop offset="41%" stopColor="#8dbaff" stopOpacity={0.14}/>
        <Stop offset="78%" stopColor="#cdfaff" stopOpacity={0.72}/><Stop offset="100%" stopColor="#b0dfff" stopOpacity={0.3}/>
      </LinearGradient>
      <LinearGradient id="low" x1="47%" y1="60%" x2="95%" y2="0%">
        <Stop offset="0%" stopColor="#c2daff" stopOpacity={0}/><Stop offset="58%" stopColor="#8ccfff" stopOpacity={0.31}/><Stop offset="100%" stopColor="#c0cfff" stopOpacity={0.58}/>
      </LinearGradient>
    </Defs>
    <Rect width="400" height="220" fill="url(#sky)"/>
    {lines.map((d,i)=><Path key={i} d={d} stroke="url(#light)" strokeWidth={0.76} fill="none"/>)}
    {fold.map((d,i)=><Path key={i} d={d} stroke="url(#low)" strokeWidth={0.69} fill="none"/>)}
  </Svg>
});
export default Current;
