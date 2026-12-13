/* Copyright 2011 Palm, Inc.  All rights reserved. */﻿
enyo.kind({
    name: "UpdatesApp",
    kind: "VFlexBox",    
    published:{
        payload:{status: "Checking"},
        currentVersion: "",
        isInternetConnectionAvailable: true,
        systemCheckInProgress: false,
        firstUse: false
    },
    
    label_button_ok: $L('OK'),
    label_button_done: $L('Done'),
    label_button_now: $L('Update Now'),
    label_button_later: $L('Update Later'),
    label_button_getInstructions: $L('Get Instructions'),
    
    defaultDisplay: [
        {name: "header", kind: "UpdateHeader", className: "page-header"},
        {kind: "VFlexBox", flex: 1, pack: "top", align: "center", components: [

            {kind: "VFlexBox", className:"box-center box", flex: 1, style: "max-height: 338px; margin: 32px 0 12px 0;", components: [
                {kind: "FadeScroller", autoVertical: true, horizontal: false, autoHorizontal: false, flex: 1, components: [
                    {name: "info", kind: "UpdateStatus"},
                    {name: "releaseNotes", kind: "UpdateWebView", showing: false}
                ]}
            ]},

			{name: "dlPill", kind: "UpdateProgress", showing: false, width: "500px", onclick: "downloadNowClick", onCancelDownload: "cancelDownloadClick"},
            {name: "doneButton", kind: "Button", caption: this.label_button_ok, showing: false, width: "500px", onclick: "doneButtonClick"},

        ]},
        {kind: "Toolbar", showing: false, className: "enyo-toolbar-light", align:"center", pack:"center", components: [
			{kind: "Button", className: "enyo-button-dark", caption: $L("Check for Updates"), width: "18.75em", onclick: "refreshClick"}
        ]},
       
        {kind: "AppMenu", components: [            
            {kind: "HelpMenu", target: "http://help.palm.com/updates/index.html"}           
        ]}
    ],
    
    firstUseDisplay: [
        
        {kind: enyo.VFlexBox, align:'center', pack: 'justify', components: [
            {name: "header", kind: "UpdateHeaderFirstUse", className: "title"},            
            {name: "info", kind: "UpdateStatusFirstUse", className: "subtitle"},
            
            {name: "updateNowButton", kind: "Button", caption: this.label_button_now, 
                showing: false, onclick: "nowButtonClick"},
            {name: "updateLaterButton", kind: "Button", caption: this.label_button_later, 
                showing: false, onclick: "laterButtonClick"},
            {name: "dlPill", kind: "UpdateProgressFirstUse", showing: false,
                onclick: "downloadNowClick", onCancelDownload: "cancelDownloadClick"}
        ]}
    ],
    
    components: [

        {kind: "Scrim", layoutKind: "VFlexLayout", align: "center", pack: "center", components: [
            {kind: "SpinnerLarge", showing: true}
        ]},
        
        {kind: "NetworkAlerts", onTap: "handleNetworkAlertResponse"},

        {kind: "UpdateDaemonService", onFailure: "handleGenericFailure", onSuccess: "handleGenericSuccess",
            components: [
                {name: "checkForUpdate", method: "CheckForUpdate", onSuccess: "handleCheckForUpdate"},
                {name: "installNow", method: "InstallNow"},//, onSuccess: "handleInstallNow"},
                {name: "downloadNow", method: "DownloadNow"},//, onSuccess: "handleDownloadNow"},
                {name: "dismissedUpdate", method: "DismissedUpdate"},//, onSuccess: "handleDismissedUpdate"},                
                {name: "cancelDownload", method: "CancelDownload", onSuccess: "handleCancelDownload"},
                {name: "getSubscription", method: "GetStatusApp", subscribe: true, onSuccess: "handleGetSubscription"},
                {name: "getStatus", method: "GetStatusApp"}//, onSuccess: "handleGetStatus"}
        ]},
        {kind: "ConnectionManagerService", onFailure: "handleGenericFailure", onSuccess: "handleGenericSuccess",
            components: [
                {name: "cmGetStatus", method: "getstatus", subscribe: true, onSuccess: "handleCMStatus"}
        ]},
        {kind: "SignalBusService", onFailure: "handleGenericFailure", onSuccess: "handleGenericSuccess",
            components: [
                {name: "registerServerStatus", method: "registerServerStatus", subscribe: true}
        ]},
        {kind: "SystemProperty", onFailure: "handleGenericFailure", onSuccess: "handleGenericSuccess",
            components: [
                {name: "getProperty", method: "systemProperties/Get"}
        ]},
        {kind: "ApplicationManagerService", onFailure: "handleGenericFailure", onSuccess: "handleGenericSuccess",
            components: [
                {name: "openDbHelp", method: "open", params: {id: "com.palm.app.help", params: {target: 'http://help.palm.com/basics/basics_db_full.html'}}}
        ]},
        
        {name: "signalAddMatch", kind: enyo.PalmService,
            service: "palm://com.palm.bus/signal/", method: "addmatch",
            subscribe: true, onSuccess: "handleBatteryLevel", onFailure: "handleBatteryLevel"},
        {name: "batteryStatus", kind: enyo.PalmService,
            service: "palm://com.palm.power/com/palm/power/", method: "batteryStatusQuery"},

        // OTAREADY: bridge to the root daemon. Enyo apps can't write files, so
        // "Install Now" calls this JS service, which writes .otaready/cmd; the
        // daemon then runs the direct-update flow.
        {name: "otareadyTrigger", kind: enyo.PalmService,
            service: "palm://org.webosarchive.otaready.service/", method: "trigger",
            onSuccess: "otareadyTriggerOk", onFailure: "otareadyTriggerFail"},
        // check / cancel / ack: same bridge, no install bookkeeping on the answer
        {name: "otareadyCmd", kind: enyo.PalmService,
            service: "palm://org.webosarchive.otaready.service/", method: "trigger",
            onSuccess: "handleGenericSuccess", onFailure: "otareadyCmdFail"}
    ],

    create: function() {
        this.inherited(arguments);
        console.log("create params= " + JSON.stringify(enyo.windowParams));
        this.userSelected = false;
        this.systemCheckInProgress = false;
        
        this.params = enyo.windowParams;
///////////////////////////////////////////////////////        
//        this.params.firstUse = true;
//        this.params.backupRestore = true;
///////////////////////////////////////////////////////
        if ("firstUse" in this.params) {
            this.firstUse = this.params.firstUse;
        }
        
        if("backupRestore" in this.params) {
            this.backupRestore = true;
            this.firstUse = true;
        }
            
        this.log("create info component");        
        // OTAREADY: battery level is wanted outside first use too: Install Now is
        // refused below OTAREADY_MIN_BATTERY, as the stock daemon did.
        this.currentBatteryPercent = undefined;
        this.$.signalAddMatch.call({"category":"/com/palm/power","method":"batteryStatus"});
        this.$.batteryStatus.call({});
        if (this.firstUse) {

            this.createComponents(this.firstUseDisplay);
            this.$.updateNowButton.setCaption(this.label_button_now);
            this.$.updateLaterButton.setCaption(this.label_button_later);

        } else {
            this.createComponents(this.defaultDisplay);

            if ("installNow" in this.params) {
                this.setPayload({status: "Available"});
            } else if ("diskSpaceNeeded" in this.params) {
                this.setPayload({status: "SpaceNeeded"});
            } else if ("installFailed" in this.params) {
                this.setPayload({status: "InstallFailed", 'version':enyo.string.escapeHtml(this.params.version)});
            } else if ("updateSuccessful" in this.params) {
                this.setPayload({status: "InstallSuccessful", 'version':enyo.string.escapeHtml(this.params.version)}); 
            } else {
    
            }
        }

        if(this.payload.status != "InstallSuccessful" && this.payload.status != "InstallFailed"){
            this.$.cmGetStatus.call();
            // OTAREADY: do NOT subscribe to the UpdateDaemon status — it would push the real
            // daemon's "UpToDate" over our offer. We drive payload from offer.json instead.
            // If the daemon is already installing (the app was closed and reopened),
            // follow that instead of checking.
            this.otareadyResumeOrCheck();
        }
    },

    checkForUpdate: function() {
        this.log('checkForUpdate (OTAREADY reroute)');
        if(this.systemCheckInProgress == false){
            this.systemCheckInProgress = true;
            if (this.$.toolbar) {
                this.$.toolbar.hide();
            }
            this.$.header.setChecking();
            this.$.info.setChecking();
            if (this.$.releaseNotes) {
                this.$.releaseNotes.setChecking();
            }
            // OTAREADY: instead of the carrier-gated palm://com.palm.update/CheckForUpdate,
            // ask otaready-daemon to check (it verifies the signed manifest) and show
            // the offer.json it writes. Note the old file's "checked" time, send the
            // command, and wait for a newer file (or give up and show what is there).
            var self = this;
            this.otareadyRead("offer.json", function(old) {
                var before = (old && old.checked) || 0;
                self.otareadyCheckWaits = 0;
                self.otareadyCheckBefore = before;
                self.$.otareadyCmd.call({cmd: "check"});
                self.otareadyWaitForOffer();
            });
        } else{
            this.log("Check already in progress");
        }
    },

    // OTAREADY: raw XHR of a daemon file (this Enyo build's enyo.xhr/enyo.json have a
    // different signature and threw during create(), blanking the app).
    otareadyRead: function(name, done) {
        var req = new XMLHttpRequest();
        req.onreadystatechange = function() {
            if (req.readyState != 4) { return; }
            var v = null;
            try { v = JSON.parse(req.responseText); } catch (e) { v = null; }
            done(v);
        };
        try {
            req.open("GET", "file:///media/internal/.otaready/" + name + "?t=" + (new Date()).getTime(), true);
            req.send(null);
        } catch (e) {
            done(null);
        }
    },

    otareadyWaitForOffer: function() {
        var self = this;
        this.otareadyRead("offer.json", function(p) {
            var fresh = p && p.checked && p.checked != self.otareadyCheckBefore;
            if (!fresh && self.otareadyCheckWaits < 45) {
                self.otareadyCheckWaits++;
                setTimeout(function() { self.otareadyWaitForOffer(); }, 1000);
                return;
            }
            self.systemCheckInProgress = false;
            self.setPayload(p || {status: "UpToDate", networkAvailable: true});
        });
    },

    otareadyResumeOrCheck: function() {
        var self = this;
        this.otareadyRead("install-status.json", function(st) {
            var s = st && st.status;
            if (s == "preparing" || s == "downloading" || s == "verifying" || s == "rebooting") {
                self.otareadyRequested = 0;
                self.otareadyRead("offer.json", function(p) {
                    self.otareadyOffer = p || {};
                    self.payload = p || {status: "Available"};
                    self.otareadyInstalling = true;
                    self.applyInstallStatus(st);
                });
            } else {
                self.checkForUpdate();
            }
        });
    },

    payloadChanged: function(){
        this.log('payloadChanged ' +  JSON.stringify(this.payload));

        if(this.cancelDownload == true) {
            return;
        }

        if (this.oldState == "InvalidUpdate") {
            return;
        }

        if( this.payload.spaceNeeded > 0) {
            this.payload.status = "SpaceNeeded";
        }

        if( "insufficientCharge" in this.payload) {
            this.insufficientCharge = this.payload.insufficientCharge;
        }

        if( "resourcesLow" in this.payload) {
            this.resourcesLow = this.payload.resourcesLow;  
        } else {
            this.resourcesLow = false;
        }

        if (this.payload.status == 'Checking') {
            if (this.payload.networkAvailable == false) {
                this.$.networkAlerts.push({type: "Data"});
            }
        }
        
        if ((this.payload.status == "Download2G") || (this.payload.status == "DownloadRetry")) {
            this.payload.status = "Waiting";
        }
////////////////////////////////////////////////////////////////////////
//        this.payload.priority = "optional"
////////////////////////////////////////////////////////////////////////
        if (this.firstUse === true && (this.payload.status != "Checking")) {
            // if backupRestore is set to true override anything the server tells us.
            if(this.backupRestore == true){
                this.log("force the update");
                this.payload.priority = "forced";
            }

            if (this.payload.priority && this.payload.priority == "optional") {
                // if optional do not go past the waiting status unless the 
                // user has selected an option.
                if(this.userSelected == false){
                    this.payload.status = "Waiting";
                }
            }
        }

        if(this.payload.status == "InstallSuccessful" || this.payload.status == "InstallFailed"){
            this.$.doneButton.show();
            this.$.doneButton.setCaption(this.label_button_done);

        } else if(this.payload.status == "Checking"){
            if (this.$.toolbar) {
                this.$.toolbar.hide();
            }

        } else if (this.payload.status == 'UpToDate') {
            // if this is an firstUse then we know that there is an update and we should retry after 5 second wait.
//            if (this.firstUse === true){  
//                setTimeout(function(){    
//                    this.updatesModel.checkForUpdates(this.callback.bind(this));
//                }.bind(this), 5000);
//                return;
//            }

            this.$.dlPill.hide();

            if (this.firstUse != true) {
                if (this.$.toolbar) {
                    this.$.toolbar.show();
                }
            } else {
                this.sendResult({"status": "uptodate"});
            }

            if (this.oldState == 'NetworkFailed' && this.payload.networkAvailable == true && this.failCount < 5) {
                console.log('Network is available again, recheck for updates.');
                this.checkForUpdate();
            } else {
                this.failCount = 0;
            }

        } else if (this.payload.status == "Waiting") {
            this.log("firstuse: " + this.firstUse);            
            if (this.firstUse === true) {
                
                if(this.userSelected == true){
                    this.$.updateNowButton.hide();
                    this.$.updateLaterButton.hide();
                    if(this.payload.networkAvailable == true){
                        this.$.downloadNow.call({});
                    }
                } else if(this.insufficientCharge == true) {
                    this.$.updateNowButton.hide();
                    if (this.payload.priority == "optional") {
                        this.$.updateLaterButton.show();
                    } else {
                        this.$.updateLaterButton.hide();
                    }
                    this.$.dlPill.hide();
                } else {                
                    if (this.payload.priority && this.payload.priority == "optional") {
                        this.$.updateNowButton.show();
                        this.$.updateLaterButton.show();
                    // if firstuse has a background update it is likely that update app will not be called.
                    // however this is here just in case.
                    } else if (this.payload.priority && this.payload.priority == "default") {
                        this.laterButtonClick();
                    } else if (this.payload.priority && this.payload.priority == "forced") {
                        // this is considered a force update.  Start the download right away.
                        this.$.downloadNow.call({});
                        this.$.dlPill.show();
                    }
                }
            } else {
                this.$.dlPill.show();    
            }            

        } else if (this.payload.status == "Downloading") {
            if(this.firstuse == true) {
                this.$.updateNowButton.hide();
                this.$.updateLaterButton.hide();
                if (this.insufficientCharge == true && this.userSelected == false){
                    this.$.dlPill.hide();
                }
            } else {
                this.networkAvailable = this.isInternetConnectionAvailable;
                this.$.dlPill.show();
            }
            if (this.$.doneButton) {
                this.$.doneButton.hide();
            }
            
        } else if (this.payload.status == "Validating") {
            this.$.dlPill.show();
            
        } else if ((this.payload.status == "Available") || (this.payload.status == "Countdown")) {
            if (this.insufficientCharge == true) {
                this.$.dlPill.hide();
            } else {
                if (this.firstUse === true){
                    this.sendResult({"status": "complete"});
                } else {
                    this.$.dlPill.show();
                }        
            }
            if (this.$.doneButton) {
                this.$.doneButton.hide();
            }

        } else if (this.payload.status == "InstallBegun") {

        } else if (this.payload.status == "SpaceNeeded") {
            this.$.dlPill.hide();
            this.$.doneButton.setCaption(this.label_button_ok);
            this.$.doneButton.show();

        } else if (this.payload.status == "InvalidUpdate") {
            if (this.firstUse === true){

            } else {
                this.$.dlPill.hide();
                this.$.doneButton.setCaption(this.label_button_ok);
                this.$.doneButton.show();
            }

        } else if (this.payload.status == "InsufficientCharge") {
            
            if (this.resourcesLow == true) {
                this.$.dlPill.hide();
                this.$.doneButton.setCaption(this.label_button_getInstructions);
                this.$.doneButton.show();
            } else {
                this.$.dlPill.hide();
            }
        } else if (this.payload.status == 'NetworkFailed') {

            if(this.oldState == "Checking") {
                this.failCount = this.failCount + 1;
                if (this.$.toolbar) {
                    this.$.toolbar.show();
                }
                this.$.dlPill.hide();
            } else {
                if (this.firstUse === true) {
                    setTimeout(function(){    
                        this.$.downloadNow.call({});
                    }.bind(this), 2000);
                } else {
                    this.$.dlPill.show();
                }
            }
            
        } else {
            this.$.dlPill.hide();
        }

        if (this.$.info) {
            this.$.info.setPayload(this.payload);
        }
        if (this.$.header) {
            this.$.header.setPayload(this.payload);
        }
        if (this.$.dlPill) {
            this.$.dlPill.setPayload(this.payload);
        }
        if (this.$.releaseNotes) {
            this.$.releaseNotes.setPayload(this.payload);
        }

        if(this.payload.status == "NetworkFailed") {
            this.log("do not record");
        } else {            
            this.log("record change");
            this.oldState = this.payload.status;
        }

    },

    refreshClick: function() {
        
        if (this.networkAvailable == false) {
            this.$.networkAlerts.push({type: "Data"});
        } else {
            this.checkForUpdate();    
        }
        
    },

    sendResult: function(params) {
        this.log(JSON.stringify(params));
        if(window.parent) {
            this.log("post message to firstuse");
            window.parent.postMessage("enyoCrossAppResult=" + JSON.stringify(params), "*");
        } else {
            this.log("no parent");
        }
    },

    nowButtonClick: function() {
        this.log();
        if (this.firstUse === true) {
            this.userSelected = true;
            this.$.updateNowButton.hide();
            this.$.updateLaterButton.hide();
            this.$.dlPill.show();
            this.doneButtonClick();
        }
    },
    
    laterButtonClick: function() {
        this.log();
        if (this.firstUse === true) {
            this.userSelected = true;
            this.$.updateNowButton.hide();
            this.$.updateLaterButton.hide();

            this.log("user choose to delay update");
            this.sendResult({"status": "background"});
            this.$.dismissedUpdate.call({});
            window.close();
        }
    },

    doneButtonClick: function() {
        this.downloadNowClick();
    },

    cancelDownloadClick: function(){
        this.log();
        if (this.otareadyInstalling) {
            // OTAREADY: the daemon stops the download and keeps what it has.
            this.$.otareadyCmd.call({cmd: "cancel"});
            return;
        }
        this.cancelDownload = true;
        this.$.cancelDownload.call();        
    },
    
    downloadNowClick: function() {
        this.log(this.payload.status);

        if(this.cancelDownload == true) {
            return;
        }

        if(this.payload.status == "InstallSuccessful" || this.payload.status == "InstallFailed"){
            // OTAREADY: the daemon shows the result until it is acknowledged.
            this.$.otareadyCmd.call({cmd: "ack"});
            setTimeout(function() { window.close(); }, 500);
        } else if ( (this.payload.status == 'Downloading') || 
                    (this.payload.status == 'Waiting') || 
                    (this.payload.status == 'NetworkFailed')) {
            this.$.downloadNow.call({});
        } else if (this.payload.status == 'Available' || this.payload.status == 'Countdown') {
            // OTAREADY: hand the install to otaready (direct-update flow), not the carrier-gated daemon.
            this.otareadyInstall();
        } else if (this.payload.status == "SpaceNeeded") {
            window.close();
        } else if (this.payload.status == "InvalidUpdate" || this.oldState == "InvalidUpdate") {
            if (this.firstUse === true) {
                this.checkForUpdate();
            } else {
                window.close(); 
            }
        } else if (this.payload.status == "InsufficientCharge") {
            this.$.openDbHelp.call();
        } else {
            this.log("Button pressed with unknown state" + JSON.stringify(this.payload) );
        }
    },

    // OTAREADY: install handoff to the root daemon. Enyo apps can't write files
    // directly, so the trigger goes through the otaready JS service, which writes
    // /media/internal/.otaready/cmd; the root daemon then runs the direct-update flow
    // (download IPKs -> session files -> make-update-uimage -> reboot into the OTA
    // ramdisk). We reflect the daemon's install-status.json back into the native UI.
    otareadyInstall: function() {
        this.log("OTAREADY install requested -> daemon via service");
        var MIN = 50;                   // OTAREADY_MIN_BATTERY, percent
        // No reading yet: ask powerd again and decide when it answers. An unknown
        // level used to skip the check (seen 2026-12-13: a freshly opened System
        // Updates armed an install at 27%). Still unknown after 8 s: refuse.
        if (this.currentBatteryPercent === undefined) {
            if (!this.otareadyBatteryWait) {
                this.otareadyBatteryWait = true;
                this.$.batteryStatus.call({});
                this.otareadyBatteryTimer = setTimeout(enyo.bind(this, function() {
                    if (!this.otareadyBatteryWait) { return; }
                    this.otareadyBatteryWait = false;
                    this.log("OTAREADY no battery reading -- install refused");
                    this.setPayload({status: "InsufficientCharge", minBattery: MIN,
                                     version: this.payload.version});
                }), 8000);
            }
            return;
        }
        if (this.currentBatteryPercent < MIN) {
            // the stock screen formats this with Enyo 0.10's percent NumberFmt, which
            // does not scale a fraction: 0.5 showed "0.5%". Pass the percent itself.
            this.setPayload({status: "InsufficientCharge", minBattery: MIN,
                             version: this.payload.version});
            return;
        }
        this.otareadyInstalling = true;
        // remember the full offer (version/size/installTime) — the daemon's status
        // updates don't carry it, and dropping installTime renders "about undefined
        // minutes" when we return to the offer screen.
        this.otareadyOffer = this.payload;
        // show the progress pill while the daemon works
        this.setPayload({status: "Downloading", version: this.payload.version,
                         size: this.payload.size, installTime: this.payload.installTime,
                         networkAvailable: true});
        // install-status.json from an earlier attempt is ignored: only a status
        // the daemon wrote after this moment counts (its "t", same clock).
        this.otareadyRequested = Math.floor(new Date().getTime() / 1000) - 1;
        this.$.otareadyTrigger.call({cmd: "install"});
    },

    otareadyCmdFail: function(inSender, inResponse) {
        // The bridge is not on the bus: nothing will answer. Show what the daemon
        // last wrote rather than spinning for 45 s.
        this.log("otaready cmd fail: " + JSON.stringify(inResponse));
        this.otareadyCheckWaits = 45;
    },

    otareadyTriggerOk: function(inSender, inResponse) {
        this.log("otaready trigger ok: " + JSON.stringify(inResponse));
        // daemon has the command; start polling its progress file
        this.pollInstallStatus();
    },

    otareadyTriggerFail: function(inSender, inResponse) {
        this.log("otaready trigger fail: " + JSON.stringify(inResponse));
        this.otareadyInstalling = false;
        this.setPayload({status: "InstallFailed", version: this.payload.version});
    },

    // Poll .otaready/install-status.json (written by the daemon) and map it to the
    // native payload states. Same raw-XHR approach as checkForUpdate/offer.json.
    pollInstallStatus: function() {
        if (!this.otareadyInstalling) { return; }
        var self = this;
        var req = new XMLHttpRequest();
        req.onreadystatechange = function() {
            if (req.readyState != 4) { return; }
            var st = null;
            try { st = JSON.parse(req.responseText); } catch(e) {}
            self.applyInstallStatus(st);
        };
        try {
            req.open("GET", "file:///media/internal/.otaready/install-status.json?t=" + (new Date()).getTime(), true);
            req.send(null);
        } catch(e) {
            setTimeout(function() { self.pollInstallStatus(); }, 2000);
        }
    },

    applyInstallStatus: function(st) {
        if (st && this.otareadyRequested && !(st.t >= this.otareadyRequested)) {
            st = null;                  // left over from an earlier attempt
        }
        var s = st && st.status;
        var offer = this.otareadyOffer || {};
        var pct = (st && st.percent) || 0;
        if (s == "preparing" || s == "downloading" || s == "verifying" || s == "rebooting") {
            // 0-40 download, 41-44 checks, 45 = about to restart into the updater
            // (the stock bar reads "unpacking" from 45).
            this.otareadyInstalling = true;
            this.setPayload({status: "Downloading", percent: pct, version: offer.version,
                             size: offer.size, installTime: offer.installTime,
                             networkAvailable: true});
            this.pollLater();
        } else if (s == "spaceneeded") {
            this.otareadyInstalling = false;
            this.setPayload({status: "SpaceNeeded", spaceNeeded: st.spaceNeeded,
                             version: offer.version});
        } else if (s == "cancelled") {
            this.otareadyInstalling = false;
            offer.status = "Available";
            this.setPayload(offer);
        } else if (s == "failed") {
            this.otareadyInstalling = false;
            // The stock text is "...#{version}..."; the reason rides along so the
            // user sees why without a log.
            this.setPayload({status: "InstallFailed",
                             version: (offer.version || "the update") +
                                      (st.reason ? " (" + enyo.string.escapeHtml(st.reason) + ")" : "")});
        } else if (s == "uptodate") {
            this.otareadyInstalling = false;
            this.setPayload({status: "UpToDate", networkAvailable: true});
        } else {
            // no status file yet: the daemon has not picked the command up
            this.pollLater();
        }
    },

    pollLater: function() {
        var self = this;
        setTimeout(function() { self.pollInstallStatus(); }, 2000);
    },

    handleGetSubscription: function(inSender, inResponse){
        this.log(JSON.stringify(inResponse));
        if (this.systemCheckInProgress == false) {
            this.setPayload(inResponse);
        }
    },
    
    handleCheckForUpdate: function(inSender, inResponse){
        this.log(JSON.stringify(inResponse));
        this.systemCheckInProgress = false;
        this.setPayload(inResponse);        
    },

    handleCancelDownload: function(inSender, inResponse){
        this.cancelDownload = false;    
    },

    handleGenericSuccess: function(inSender, inResponse) {
        this.log("generic success: " + JSON.stringify(inResponse));
    },

    handleGenericFailure: function(inSender, inResponse) {
        this.log("generic failure: " + JSON.stringify(inResponse));
    },

    handleCMStatus: function(inSender, inResponse) {
        this.log("CM " + JSON.stringify(inResponse));
        
        this.setIsInternetConnectionAvailable(inResponse.isInternetConnectionAvailable);
        if(this.serviceRequest){
            console.log("current payload: " + JSON.stringify(this.payload));
            this.setPayload(this.payload);
        }        
    },

    handleRegistrationStatusUpdate: function(inSender, inResponse) {
        this.log("UpdateDaemon Service state: " + inResponse.connected);
        this.updateDaemonRunning = inResponse.connected;
        if (inResponse.connected == true) {
            if(!this.serviceRequest) {
               this.serviceRequest = this.$.getSubscription.call();
            }
        } else {
            if(this.serviceRequest) {
                this.serviceRequest.finish();
                this.serviceRequest = undefined;
            }
            if(this.payload.status == "Checking") {
                this.$.checkForUpdate.call({"firstUse": this.firstUse});
            }
        }
    },
    
    handleNetworkAlertResponse: function(inSender, inResponse) {
        this.log(JSON.stringify(inResponse));
    },
    
    handleBatteryLevel: function(inSender, inResponse) {        
        this.log(JSON.stringify(inResponse));
        
        if (typeof inResponse.percent_ui !== "number") {
            // OTAREADY: the subscription's first answer is a bare returnValue. A
            // batteryStatusQuery sent before the match was in place gets its
            // answer as a signal nobody heard, so ask again now that it is.
            if (inResponse.returnValue && this.currentBatteryPercent === undefined) {
                this.$.batteryStatus.call({});
            }
            return;
        }
        
        this.currentBatteryPercent = inResponse.percent_ui;
        // OTAREADY: an Install Now tap was waiting for this reading
        if (this.otareadyBatteryWait) {
            this.otareadyBatteryWait = false;
            clearTimeout(this.otareadyBatteryTimer);
            this.otareadyInstall();
        }
//        this.$.percent.setContent(this.currentBatteryPercent + "%");
    }
});

