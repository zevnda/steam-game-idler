// Whatever a plugin logs ends up in the app's log, which is where run.mjs reads the result.
sgi.ui.handle('report', report => console.warn(`REPORT ${JSON.stringify(report)}`))
