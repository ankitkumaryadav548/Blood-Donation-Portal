const Request = require('../models/Request');
const Donor = require('../models/Donor');
const { awardPoints } = require('./gamificationController');
const { calculateMatchScore } = require('../utils/matchScore');

const enrichAndSortDonors = (requestObj, donors) => {
  return (donors || [])
    .map((donor) => {
      const donorObj = typeof donor.toObject === 'function' ? donor.toObject() : { ...donor };
      const score = calculateMatchScore(requestObj, donorObj);
      return {
        ...donorObj,
        ...score,
      };
    })
    .sort((a, b) => {
      if (b.matchPercentage !== a.matchPercentage) {
        return b.matchPercentage - a.matchPercentage;
      }
      if (a.recentlyDonated !== b.recentlyDonated) {
        return a.recentlyDonated ? 1 : -1;
      }
      return 0;
    });
};

/**
 * Refresh matchedDonors on pending requests from currently available donors,
 * attach location/distance match scores, and return plain objects sorted by match %.
 */
const refreshPendingMatches = async (requests) => {
  const pending = requests.filter((r) => r.status === 'pending');

  let donorsByGroup = new Map();
  if (pending.length > 0) {
    const bloodGroups = [...new Set(pending.map((r) => r.bloodGroupNeeded))];
    const availableDonors = await Donor.find({
      bloodGroup: { $in: bloodGroups },
      availability: 'available',
    }).populate('userId', 'name phoneNo email');

    for (const donor of availableDonors) {
      if (!donorsByGroup.has(donor.bloodGroup)) {
        donorsByGroup.set(donor.bloodGroup, []);
      }
      donorsByGroup.get(donor.bloodGroup).push(donor);
    }
  }

  return Promise.all(
    requests.map(async (reqDoc) => {
      const reqObj = typeof reqDoc.toObject === 'function' ? reqDoc.toObject() : { ...reqDoc };

      if (reqObj.status === 'pending') {
        const liveDonors = donorsByGroup.get(reqObj.bloodGroupNeeded) || [];
        const liveIds = liveDonors.map((d) => String(d._id));
        const storedIds = (reqObj.matchedDonors || []).map((d) => String(d._id || d));

        const changed =
          liveIds.length !== storedIds.length ||
          liveIds.some((id, idx) => id !== storedIds[idx]);

        if (changed) {
          await Request.updateOne(
            { _id: reqObj._id },
            { $set: { matchedDonors: liveDonors.map((d) => d._id) } }
          );
        }
        reqObj.matchedDonors = enrichAndSortDonors(reqObj, liveDonors);
      } else {
        reqObj.matchedDonors = enrichAndSortDonors(reqObj, reqObj.matchedDonors);
      }

      return reqObj;
    })
  );
};

// Create blood request
exports.createRequest = async (req, res) => {
  try {
    const {
      bloodGroupNeeded,
      hospitalName,
      location,
      country,
      state,
      city,
      urgencyLevel,
      unitsRequired,
      latitude,
      longitude,
      description,
    } = req.body;

    if (!bloodGroupNeeded || !hospitalName || !location || !unitsRequired) {
      return res.status(400).json({ message: 'Please provide all required fields' });
    }

    const request = await Request.create({
      userId: req.user.id,
      bloodGroupNeeded,
      hospitalName,
      location,
      country: country || 'India',
      state: state || '',
      city: city || '',
      urgencyLevel: urgencyLevel || 'medium',
      unitsRequired,
      latitude: latitude || null,
      longitude: longitude || null,
      description: description || '',
    });

    // Find matching donors
    const matchedDonors = await Donor.find({
      bloodGroup: bloodGroupNeeded,
      availability: 'available',
    }).select('_id');

    request.matchedDonors = matchedDonors.map((donor) => donor._id);
    await request.save();

    // Award points for creating a request (10 pts)
    await awardPoints(req.user.id, 10, 20);

    res.status(201).json({
      success: true,
      message: 'Blood request created successfully',
      request,
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to create request', error: error.message });
  }
};

// Get all requests
exports.getAllRequests = async (req, res) => {
  try {
    const { status, bloodGroup, urgency } = req.query;
    let query = {};

    if (req.user?.role === 'recipient') {
      query.userId = req.user.id;
    }

    if (req.user?.role === 'donor') {
      const donor = await Donor.findOne({ userId: req.user.id });
      if (!donor || (bloodGroup && bloodGroup !== donor.bloodGroup)) {
        return res.status(200).json({
          success: true,
          count: 0,
          requests: [],
        });
      }
      query.bloodGroupNeeded = donor.bloodGroup;
    } else if (bloodGroup) {
      query.bloodGroupNeeded = bloodGroup;
    }

    if (status) query.status = status;
    if (urgency) query.urgencyLevel = urgency;

    let requestsQuery = Request.find(query)
      .populate('userId', 'name phoneNo email')
      .sort({ createdAt: -1 });

    if (req.user?.role !== 'donor') {
      requestsQuery = requestsQuery.populate({
        path: 'matchedDonors',
        populate: {
          path: 'userId',
          select: 'name phoneNo email',
        },
      });
    }

    const requests = await requestsQuery;

    const resultRequests =
      req.user?.role === 'donor'
        ? requests.map((r) => {
            const obj = r.toObject();
            obj.matchedDonors = [];
            return obj;
          })
        : await refreshPendingMatches(requests);

    res.status(200).json({
      success: true,
      count: resultRequests.length,
      requests: resultRequests,
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch requests', error: error.message });
  }
};

// Get specific request
exports.getRequest = async (req, res) => {
  try {
    let requestQuery = Request.findById(req.params.id).populate('userId', 'name phoneNo email');

    if (req.user?.role !== 'donor') {
      requestQuery = requestQuery.populate({
        path: 'matchedDonors',
        populate: {
          path: 'userId',
          select: 'name phoneNo email',
        },
      });
    }

    const request = await requestQuery;

    if (!request) {
      return res.status(404).json({ message: 'Request not found' });
    }

    if (
      req.user?.role === 'recipient' &&
      String(request.userId?._id || request.userId) !== String(req.user.id)
    ) {
      return res.status(403).json({
        message: 'Access denied. Recipients can only view their own blood requests.',
      });
    }

    if (req.user?.role === 'donor') {
      const donor = await Donor.findOne({ userId: req.user.id });
      if (!donor) {
        return res.status(403).json({
          message: 'Access denied. Complete your donor profile to view matching blood requests.',
        });
      }
      if (request.bloodGroupNeeded !== donor.bloodGroup) {
        return res.status(403).json({
          message: 'Access denied. Donors can only view blood requests matching their blood group.',
        });
      }
      const requestObj = request.toObject();
      requestObj.matchedDonors = [];
      return res.status(200).json({ success: true, request: requestObj });
    }

    const [enrichedRequest] = await refreshPendingMatches([request]);

    res.status(200).json({ success: true, request: enrichedRequest });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch request', error: error.message });
  }
};

// Get user's requests
exports.getUserRequests = async (req, res) => {
  try {
    const requests = await Request.find({ userId: req.user.id })
      .populate({
        path: 'matchedDonors',
        populate: {
          path: 'userId',
          select: 'name phoneNo email',
        },
      })
      .sort({ createdAt: -1 });

    const enrichedRequests = await refreshPendingMatches(requests);

    res.status(200).json({
      success: true,
      count: enrichedRequests.length,
      requests: enrichedRequests,
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch user requests', error: error.message });
  }
};

// Update request status
exports.updateRequestStatus = async (req, res) => {
  try {
    const { status } = req.body;

    if (!['pending', 'fulfilled', 'cancelled'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const request = await Request.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    ).populate({
      path: 'matchedDonors',
      populate: {
        path: 'userId',
        select: 'name phoneNo email',
      },
    });

    if (!request) {
      return res.status(404).json({ message: 'Request not found' });
    }

    // Award points if fulfilled
    if (status === 'fulfilled') {
      // Award points to the requester (50 pts for closing a request)
      await awardPoints(request.userId, 50, 100);

      // If a specific donor was specified as fulfilling it (or first matched donor)
      const { fulfilledBy } = req.body;
      if (fulfilledBy) {
        const donor = await Donor.findById(fulfilledBy);
        if (donor) {
          // Award points to the donor (500 pts for saving a life!)
          await awardPoints(donor.userId, 500, 1000, 'Life Saver');
          
          // Increment total donations
          donor.totalDonations += 1;
          donor.lastDonationDate = new Date();
          await donor.save();
        }
      }
    }

    res.status(200).json({
      success: true,
      message: 'Request status updated successfully',
      request,
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update request status', error: error.message });
  }
};

// Search matching donors for a request
exports.searchMatchingDonors = async (req, res) => {
  try {
    if (req.user?.role === 'recipient' || req.user?.role === 'donor') {
      return res.status(403).json({
        message: 'Access denied. You are not allowed to browse all donors.',
      });
    }

    const { bloodGroup, location } = req.query;

    if (!bloodGroup) {
      return res.status(400).json({ message: 'Blood group is required' });
    }

    let query = {
      bloodGroup,
      availability: 'available',
    };

    if (location) {
      query.location = new RegExp(location, 'i');
    }

    const donors = await Donor.find(query)
      .populate('userId', 'name phoneNo email')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: donors.length,
      donors,
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to search donors', error: error.message });
  }
};

// Delete request
exports.deleteRequest = async (req, res) => {
  try {
    const request = await Request.findById(req.params.id);

    if (!request) {
      return res.status(404).json({ message: 'Request not found' });
    }

    // Only the creator or admin can delete
    if (request.userId.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized to delete this request' });
    }

    await Request.findByIdAndDelete(req.params.id);

    res.status(200).json({
      success: true,
      message: 'Request deleted successfully',
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete request', error: error.message });
  }
};
