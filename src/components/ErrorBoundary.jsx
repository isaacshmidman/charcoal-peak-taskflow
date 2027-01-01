// @ts-nocheck
/**
 * @file What shows when a page breaks, in place of a blank screen.
 *
 * React takes the whole tree down when something throws while drawing.
 * Two of these stop that: one round the page inside the app's frame
 * (Layout), so the navigation stays and another page is one click away, and
 * one round everything (App) for a break in the frame itself.
 *
 * A `quiet` one shows nothing at all, for what is not on screen until asked.
 *
 * It says what happened in plain words, offers to try again or reload,
 * and tells the server (lib/report-error.js) so the log knows. Going to
 * another page clears it (`resetKey` is the address). If trying again fails
 * too, it offers "Copy the details" for whoever is helping.
 */
import { Component } from "react";
import Trouble from "@/components/Trouble";
import { isChunkLoadError } from "@/lib/lazy-page";
import { reportError } from "@/lib/report-error";
import { copyDetails } from "@/lib/trouble-details";

export default class ErrorBoundary extends Component {
  state = { error: null, tries: 0, copied: false };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    reportError(isChunkLoadError(error) ? "chunk" : "render", error);
  }

  componentDidUpdate(previous) {
    if (previous.resetKey !== this.props.resetKey && (this.state.error || this.state.tries)) this.setState({ error: null, tries: 0, copied: false });
  }

  render() {
    const { error, tries, copied } = this.state;
    if (!error) return this.props.children;
    if (this.props.quiet) return null;

    // The page's code couldn't be fetched: almost always no connection.
    const notFetched = isChunkLoadError(error);
    return (
      <Trouble
        full={this.props.full}
        testid="page-broke"
        title={notFetched ? "This page couldn't be loaded" : "This page stopped working"}
        actions={[
          { label: "Try again", onClick: () => this.setState({ error: null, tries: tries + 1, copied: false }) },
          { label: "Reload", onClick: () => window.location.reload(), main: true },
          ...(tries ? [{
            label: copied ? "Copied" : "Copy the details",
            onClick: () => copyDetails(notFetched ? "A page couldn't be loaded" : "A page stopped working", error).then((ok) => this.setState({ copied: ok })),
          }] : []),
        ]}
      >
        {notFetched
          ? "It isn't on this device yet and couldn't be fetched. Check the connection, then try again."
          : "Something went wrong while showing it. What you've written is kept. Try again, or reload Zephyrly."}
      </Trouble>
    );
  }
}
