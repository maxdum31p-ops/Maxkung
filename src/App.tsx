/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import RocketGame from './components/RocketGame';

export default function App() {
  return (
    <div id="app-root-container" className="min-h-screen w-full bg-slate-950 text-white flex flex-col justify-center items-center p-4 relative overflow-hidden select-none">
      {/* Background radial ambient glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/4 w-[500px] h-[500px] bg-indigo-500/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-1/4 left-1/3 w-[300px] h-[300px] bg-cyan-500/5 rounded-full blur-[100px] pointer-events-none" />
      
      {/* Centered Main Game Component */}
      <main className="relative z-10 w-full max-w-lg flex-1 flex flex-col justify-center items-center">
        <RocketGame />
      </main>

      {/* Decorative footer credits (minimalist & clean) */}
      <footer className="mt-4 text-center z-10 pointer-events-none select-none">
        <p className="text-[10px] text-slate-500 font-mono uppercase tracking-widest">
          Space Cadet Interceptor • AI Studio Built
        </p>
      </footer>
    </div>
  );
}

