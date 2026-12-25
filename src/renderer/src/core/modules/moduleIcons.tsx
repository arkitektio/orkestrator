import { AudioLines, Database, FileText, Home, Landmark, Mail, MapPinned, MessageCircle, Podcast, Settings, ShoppingBasket, Users2, Waypoints, Workflow, Zap } from "lucide-react";

/**
 * Module key to icon.
 *
 * Lifted out of `PrivateNavigationBar` so the command palette can label its
 * navigation rows with the same glyphs the rail uses — a module should look the
 * same wherever you reach it from.
 */
export const matchIcon = (key: string) => {
  switch (key) {
    case "rekuest":
      return <Podcast className="h-4 w-4" />;
    case "mikro":
      return <Database className="h-4 w-4" />;
    case "omeroark":
      return <Database strokeWidth={1} className="h-4 w-4" />;
    case "fluss":
      return <Workflow className="h-4 w-4" />;
    case "lok":
      return <Users2 className="h-4 w-4" />;
    case "settings":
      return <Settings className="h-4 w-4" />;
    case "kabinet":
      return <ShoppingBasket className="h-4 w-4" />;
    case "kraph":
      return <Waypoints className="h-4 w-4" />;
    case "alpaka":
      return <MessageCircle className="h-4 w-4" />;
    case "dokuments":
      return <FileText className="h-4 w-4" />;
    case "lovekit":
      return <AudioLines className="h-4 w-4" />;
    case "bank":
      return <Landmark className="h-4 w-4" />;
    case "kuvert":
      return <Mail className="h-4 w-4" />;
    case "lokate":
      return <MapPinned className="h-4 w-4" />;
    case "elektro":
      return <Zap className="h-4 w-4" />;
    default:
      return <Home className="h-4 w-4" />;
  }
};

/** The same glyph, for a palette row. */
export const moduleIcon = (key: string, className = "h-4 w-4") => (
  <span
    className={`inline-flex items-center justify-center ${className} [&_svg]:h-4 [&_svg]:w-4`}
  >
    {matchIcon(key)}
  </span>
);
