"use client";
import { Component, type ReactNode } from "react";

/** One part of a long page. If it can't be drawn (a server newer than this page sent something it doesn't know), it
 *  says so in its own place and the rest of the page stays up. `at` keeps the part's address for links to it. */
export class Part extends Component<{ name: string; at?: string; children: ReactNode }, { broke: boolean }> {
  state = { broke: false };
  static getDerivedStateFromError() { return { broke: true }; }
  render() {
    if (!this.state.broke) return this.props.children;
    return <section id={this.props.at} className="ev-sec" role="note"><p className="lede">{this.props.name} can&rsquo;t be shown right now. The rest of this page is not affected.</p></section>;
  }
}
