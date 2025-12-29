import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Quantitative Finance - MPT Portfolio Optimizer",
  description:
    "Modern Portfolio Theory-based portfolio optimization with DCA strategies",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-slate-50 min-h-screen">
        <div className="container mx-auto px-4 py-8 max-w-7xl">
          {/* Financial-style Header */}
          <header className="mb-8">
            <div className="flex items-center gap-4 mb-2">
              <div className="w-12 h-12 bg-gradient-to-br from-blue-600 to-blue-800 rounded-xl flex items-center justify-center shadow-lg">
                <svg
                  className="w-7 h-7 text-white"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"
                  />
                </svg>
              </div>
              <div>
                <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
                  Quantitative Finance
                </h1>
                <p className="text-slate-500 text-sm font-medium">
                  MPT-based Portfolio Optimization
                </p>
              </div>
            </div>
            <div className="h-px bg-gradient-to-r from-slate-200 via-slate-300 to-transparent mt-4" />
          </header>

          {/* Navigation */}
          <nav className="mb-8">
            <div className="flex gap-2">
              <NavLink href="/" icon="crypto">
                Crypto DCA
              </NavLink>
              <NavLink href="/vietnam" icon="stocks">
                Vietnam Stocks
              </NavLink>
            </div>
          </nav>

          {/* Main Content */}
          <main>{children}</main>

          {/* Footer */}
          <footer className="mt-16 pt-8 border-t border-slate-200">
            <div className="space-y-4">
              {/* Disclaimer */}
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                <div className="flex items-start gap-3">
                  <svg
                    className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                    />
                  </svg>
                  <div className="text-sm text-amber-800">
                    <p className="font-semibold mb-1">Disclaimer</p>
                    <p className="text-amber-700">
                      This tool is for educational and informational purposes only.
                      Past performance does not guarantee future results.
                      All investments carry risk, and you should conduct your own research
                      and consult with a qualified financial advisor before making any investment decisions.
                      The authors are not responsible for any financial losses incurred from using this tool.
                    </p>
                  </div>
                </div>
              </div>

              {/* Footer Info */}
              <div className="flex flex-col sm:flex-row items-center justify-between text-sm text-slate-500 gap-2">
                <p>Powered by Modern Portfolio Theory with regime detection</p>
                <div className="flex items-center gap-2">
                  <span>Made with ❤️ by KaneNg</span>
                </div>
              </div>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}

function NavLink({
  href,
  icon,
  children,
}: {
  href: string;
  icon: "crypto" | "stocks";
  children: React.ReactNode;
}) {
  const icons = {
    crypto: (
      <svg
        className="w-4 h-4"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
        />
      </svg>
    ),
    stocks: (
      <svg
        className="w-4 h-4"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z"
        />
      </svg>
    ),
  };

  return (
    <a
      href={href}
      className="group flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium text-slate-600 hover:text-slate-900 hover:bg-white hover:shadow-sm transition-all duration-200 border border-transparent hover:border-slate-200"
    >
      <span className="text-blue-600 group-hover:text-blue-700">
        {icons[icon]}
      </span>
      {children}
    </a>
  );
}
