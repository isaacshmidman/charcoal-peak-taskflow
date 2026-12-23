/**
 * @file The shared components Claude Design can use as they are, as
 * window.Zephyrly. Only ones that draw what they are given: nothing here
 * may fetch, or need the router. Add one here and in COMPONENTS
 * (system.mjs), and it is there after the next export.
 */
import Logo from "@/components/Logo";
import PageHeader from "@/components/PageHeader";
import CompactTaskCard from "@/components/tasks/CompactTaskCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ClearButton } from "@/components/ui/clear-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

// The app's dark styles hang on a `dark` class; Claude Design says which
// theme a preview is in with data-theme.
const page = document.documentElement;
const followTheme = () => {
  if (page.dataset.theme) page.classList.toggle("dark", page.dataset.theme === "dark");
};
followTheme();
new MutationObserver(followTheme).observe(page, { attributes: true, attributeFilter: ["data-theme"] });

window.Zephyrly = {
  Badge, Button, Card, CardContent, CardHeader, CardTitle, Checkbox, ClearButton, CompactTaskCard, Input, Label, Logo, PageHeader, Switch, Textarea,
};
