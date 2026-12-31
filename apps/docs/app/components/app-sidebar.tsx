import { ChevronRight, Package } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "react-router";
import { GithubIcon } from "~/components/icons";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "~/components/ui/sidebar";
import { getPage, navigation } from "~/nav.config";

export function AppSidebar() {
  const location = useLocation();
  const { setOpenMobile } = useSidebar();
  const currentPath = getPage(location.pathname)?.href ?? location.pathname;

  // Keep manual choices above the mobile sheet, which unmounts when closed.
  const [choices, setChoices] = useState<
    Record<string, { open: boolean; path: string }>
  >({});

  return (
    <Sidebar>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              className="max-md:min-h-11"
              render={<Link to="/" onClick={() => setOpenMobile(false)} />}
            >
              <span className="font-heading text-base font-bold tracking-[-0.02em]">
                effect-boxes
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <nav aria-label="Documentation">
          {navigation.map((section) => {
            const items = (
              <SidebarGroupContent
                className={section.collapsible ? "pl-3" : undefined}
              >
                <SidebarMenu>
                  {section.items.map((item) => (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        className="max-md:min-h-11"
                        render={
                          <Link
                            to={item.href}
                            onClick={() => setOpenMobile(false)}
                            aria-current={
                              currentPath === item.href ? "page" : undefined
                            }
                          />
                        }
                        isActive={currentPath === item.href}
                      >
                        {item.label}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            );
            if (!section.collapsible) {
              return (
                <SidebarGroup key={section.title}>
                  <SidebarGroupLabel>{section.title}</SidebarGroupLabel>
                  {items}
                </SidebarGroup>
              );
            }

            const active = section.items.some(
              (item) => item.href === currentPath
            );
            const choice = choices[section.title];
            const open =
              choice?.open || (active && choice?.path !== currentPath);
            // A reader can toggle the native disclosure before React attaches.
            // Capture that choice on mount as well as subsequent toggle events.
            function remember(node: HTMLDetailsElement | null) {
              if (!node || node.open === open) return;
              const next = { open: node.open, path: currentPath };
              setChoices((previous) => ({
                ...previous,
                [section.title]: next,
              }));
            }
            return (
              <SidebarGroup key={section.title} className="py-0">
                <details
                  ref={remember}
                  open={open}
                  onToggle={(event) => remember(event.currentTarget)}
                  suppressHydrationWarning
                  className="group/reference"
                >
                  <SidebarGroupLabel
                    render={<summary aria-label={section.title} />}
                    className="h-9 cursor-pointer list-none justify-between font-medium text-sidebar-foreground hover:bg-sidebar-accent max-md:min-h-11 [&::-webkit-details-marker]:hidden"
                  >
                    {section.title}
                    <ChevronRight
                      aria-hidden="true"
                      className="group-open/reference:rotate-90"
                    />
                  </SidebarGroupLabel>
                  {items}
                </details>
              </SidebarGroup>
            );
          })}
        </nav>
      </SidebarContent>

      <SidebarFooter>
        <div className="flex items-center justify-between py-2">
          <a
            href="https://lloydrichards.dev"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center max-md:min-h-11 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            lloydrichards.dev
          </a>
          <div className="flex items-center gap-1 md:gap-3">
            <a
              href="https://github.com/lloydrichards/effect-boxes"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center max-md:size-11 text-muted-foreground hover:text-foreground transition-colors"
              title="GitHub"
            >
              <GithubIcon className="size-4" />
            </a>
            <a
              href="https://www.npmjs.com/package/effect-boxes"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center max-md:size-11 text-muted-foreground hover:text-foreground transition-colors"
              title="npm"
            >
              <Package className="size-4" />
            </a>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
