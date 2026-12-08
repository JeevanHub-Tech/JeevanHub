const RoutePageShell = ({ children }) => (
	<div className="mt-20 box-border flex min-h-[calc(100vh-80px)] flex-col pt-8 lg:mt-33.25 lg:min-h-[calc(100vh-133px)] *:grow *:shrink-0 *:basis-auto" data-testid="route-page-shell">
		{children}
	</div>
);

export default RoutePageShell;
