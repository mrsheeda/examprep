import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata={title:"ExamPrep | Quiz & Mock Tests",description:"Build confidence, one question at a time."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
